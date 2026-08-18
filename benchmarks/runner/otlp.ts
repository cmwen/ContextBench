import { createServer, type Server } from "node:http";
import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

/** A small OTLP/HTTP JSON sink used by CLI adapters during a benchmark run. */
export interface OtlpCapture {
  server: Server;
  /** URL to put in OTEL_EXPORTER_OTLP_ENDPOINT (the path is intentionally omitted). */
  endpoint: string;
  port: number;
  close(): Promise<void>;
}

export async function startOtlpCaptureServer(rawPath: string, host = "127.0.0.1", port = 0): Promise<OtlpCapture> {
  await mkdir(dirname(rawPath), { recursive: true });
  const server = createServer((request, response) => {
    if (request.method !== "POST") {
      response.statusCode = 405;
      response.end();
      return;
    }
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("error", () => response.end());
    request.on("end", async () => {
      try {
        const body = Buffer.concat(chunks).toString("utf8");
        // Keep one complete export per line so the raw file can be replayed.
        const value: unknown = JSON.parse(body);
        await appendFile(rawPath, `${JSON.stringify(value)}\n`, "utf8");
        response.statusCode = 200;
        response.setHeader("content-type", "application/json");
        response.end("{}");
      } catch {
        response.statusCode = 400;
        response.end();
      }
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Unable to determine OTLP capture port");
  return {
    server,
    port: address.port,
    endpoint: `http://${host}:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())),
  };
}
