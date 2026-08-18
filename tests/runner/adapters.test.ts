import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildGrokCommand, parseGrokTelemetry } from "../../benchmarks/runner/grok";
import { buildAntigravityCommand, parseAntigravityTelemetry } from "../../benchmarks/runner/antigravity";

async function fixture(name: string, content: string) {
  const directory = await mkdtemp(join(tmpdir(), "contextbench-adapter-"));
  await writeFile(join(directory, name), content);
  return directory;
}

describe("Grok CLI adapter", () => {
  it("builds the streaming command and parses API-request OTLP spans", async () => {
    const command = buildGrokCommand({ prompt: "fix it", workdir: "/repo", model: "grok-code", sessionId: "s-1", rawDirectory: "/tmp" }, { otlpEndpoint: "http://127.0.0.1:4318" });
    expect(command).toMatchObject({ executable: "grok", args: ["-p", "fix it", "--output-format", "streaming-json", "--cwd", "/repo", "--session-id", "s-1", "--model", "grok-code"] });
    expect(command.environment).toMatchObject({ GROK_EXTERNAL_OTEL: "1", OTEL_EXPORTER_OTLP_ENDPOINT: "http://127.0.0.1:4318" });
    const directory = await fixture("otel.jsonl", JSON.stringify({ resourceSpans: [{ scopeSpans: [{ spans: [{ name: "api_request", attributes: [{ key: "session_id", value: { stringValue: "s-1" } }, { key: "input_tokens", value: { intValue: "100" } }, { key: "output_tokens", value: { intValue: "20" } }] }] }] }] }));
    const result = parseGrokTelemetry(directory, "s-1");
    expect(result.inputTokens).toBe(100);
    expect(result.outputTokens).toBe(20);
  });
});

describe("Antigravity CLI adapter", () => {
  it("parses the final stream result and cache usage", async () => {
    const command = buildAntigravityCommand({ prompt: "fix it", workdir: "/repo", sessionId: "conversation-1", rawDirectory: "/tmp" });
    expect(command).toEqual({ executable: "agy", args: ["-p", "fix it", "--output-format", "stream-json", "--add-dir", "/repo"], environment: expect.any(Object) });
    const directory = await fixture("agy.jsonl", `${JSON.stringify({ type: "text", usage: { input_tokens: 2, output_tokens: 3 } })}\n${JSON.stringify({ type: "result", conversationId: "conversation-1", usage: { inputTokens: 100, outputTokens: 15, cacheReadTokens: 80, totalTokens: 115 } })}\n`);
    expect(parseAntigravityTelemetry(directory, "conversation-1")).toMatchObject({ inputTokens: 100, outputTokens: 15, cachedInputTokens: 80, totalTokens: 115, providerSessionId: "conversation-1" });
    expect(parseAntigravityTelemetry(directory, "")).toMatchObject({ inputTokens: 100, outputTokens: 15, cachedInputTokens: 80, totalTokens: 115, providerSessionId: "conversation-1" });
  });
});
