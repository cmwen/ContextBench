import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { CliAdapter, CliCommand, CliRunRequest, NativeTokenTelemetry } from "./types.ts";

export interface GrokCommandOptions { otlpEndpoint?: string; }

export function buildGrokCommand(request: CliRunRequest, options: GrokCommandOptions = {}): CliCommand {
  const args = ["-p", request.prompt, "--output-format", "streaming-json", "--cwd", request.workdir, "--session-id", request.sessionId];
  if (request.autoApprove) args.push("--permission-mode", "auto");
  if (request.model) args.push("--model", request.model);
  const endpoint = request.otelEndpoint ?? options.otlpEndpoint ?? process.env.CONTEXTBENCH_GROK_OTLP_ENDPOINT;
  const environment = { ...process.env };
  if (endpoint) {
    environment.GROK_EXTERNAL_OTEL = "1";
    environment.OTEL_EXPORTER_OTLP_ENDPOINT = endpoint;
    environment.OTEL_EXPORTER_OTLP_PROTOCOL = "http/json";
    environment.OTEL_LOGS_EXPORTER = "otlp";
    environment.OTEL_METRICS_EXPORTER = "otlp";
    environment.OTEL_EXPORTER_OTLP_HEADERS = environment.OTEL_EXPORTER_OTLP_HEADERS ?? "";
  }
  return { executable: "grok", args, environment };
}

function record(value: unknown): value is Record<string, unknown> { return !!value && typeof value === "object" && !Array.isArray(value); }
function number(value: unknown): number | null { return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : null; }
function get(obj: Record<string, unknown>, names: string[]): number | null {
  for (const name of names) {
    const parts = name.split("."); let value: unknown = obj;
    for (const part of parts) value = record(value) ? value[part] : undefined;
    const n = number(value ?? obj[name]); if (n !== null) return n;
  }
  return null;
}
function sessionOf(obj: Record<string, unknown>): string | null {
  for (const key of ["session_id", "sessionId", "conversation_id", "conversationId", "gen_ai.conversation.id"]) {
    const value = obj[key]; if (typeof value === "string") return value;
  }
  return null;
}
function withAttributes(obj: Record<string, unknown>): Record<string, unknown> {
  const attributes = obj.attributes;
  if (!Array.isArray(attributes)) return obj;
  const merged = { ...obj };
  for (const attribute of attributes) {
    if (!record(attribute) || typeof attribute.key !== "string" || !record(attribute.value)) continue;
    const value = attribute.value;
    merged[attribute.key] = value.stringValue ?? value.intValue ?? value.doubleValue ?? value.boolValue;
  }
  return merged;
}
function usage(obj: Record<string, unknown>) {
  return {
    input: get(obj, ["input_tokens", "inputTokens", "prompt_tokens", "promptTokens", "gen_ai.usage.input_tokens"]),
    output: get(obj, ["output_tokens", "outputTokens", "completion_tokens", "completionTokens", "gen_ai.usage.output_tokens"]),
    reasoning: get(obj, ["reasoning_tokens", "reasoningTokens", "gen_ai.usage.reasoning_tokens"]),
    cache: get(obj, ["cache_read_tokens", "cacheReadTokens", "cached_input_tokens", "cachedInputTokens", "gen_ai.usage.cache_read_tokens"]),
    total: get(obj, ["total_tokens", "totalTokens", "gen_ai.usage.total_tokens"]),
  };
}
function files(rawDirectory: string): string[] { return existsSync(rawDirectory) ? readdirSync(rawDirectory).filter(file => file.endsWith(".jsonl") || file.endsWith(".json")).map(file => join(rawDirectory, file)) : []; }

export function parseGrokTelemetry(rawDirectory: string, expectedSessionId: string): NativeTokenTelemetry {
  const events: Record<string, unknown>[] = [];
  for (const path of files(rawDirectory)) for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    if (!line.trim()) continue; try { const value = JSON.parse(line); if (record(value)) events.push(value); } catch { /* retain raw evidence; ignore non-JSON CLI noise */ }
  }
  const candidates: { obj: Record<string, unknown>; u: ReturnType<typeof usage> }[] = [];
  const visit = (value: unknown, inheritedSession: string | null = null) => {
    if (Array.isArray(value)) { for (const item of value) visit(item, inheritedSession); return; }
    if (!record(value)) return;
    const flattened = withAttributes(value);
    const session = sessionOf(flattened) ?? inheritedSession;
    const u = usage(flattened);
    if ((session === expectedSessionId || !session) && Object.values(u).some(v => v !== null)) candidates.push({ obj: flattened, u });
    for (const child of Object.values(value)) visit(child, session);
  };
  for (const event of events) visit(event);
  // An API-request span is authoritative. Metrics are only used when no span usage was exported.
  const preferred = candidates.filter(({ obj }) => /api.?request|chat|completion|span/i.test(String(obj.event ?? obj.name ?? obj.type ?? "")));
  const selected = preferred.length ? preferred : candidates;
  const sum = (field: keyof ReturnType<typeof usage>) => selected.reduce<number | null>((total, item) => item.u[field] === null ? total : (total ?? 0) + item.u[field]!, null);
  const input = sum("input"), output = sum("output"), reasoning = sum("reasoning"), cache = sum("cache");
  const reportedTotal = sum("total"); const total = reportedTotal ?? (input === null && output === null ? null : (input ?? 0) + (output ?? 0));
  const model = selected.map(({ obj }) => String(obj.model ?? obj["gen_ai.request.model"] ?? obj["gen_ai.response.model"] ?? "")).find(Boolean) ?? null;
  return { inputTokens: input, cachedInputTokens: cache, cacheWriteTokens: null, outputTokens: output, reasoningTokens: reasoning, totalTokens: total, totalTokensSource: reportedTotal !== null ? "reported" : total === null ? null : "derived-from-reported-components", providerSessionId: expectedSessionId || null, model, rawTelemetryPaths: files(rawDirectory) };
}

export const grokAdapter: CliAdapter = { id: "grok", buildCommand: buildGrokCommand, parseTelemetry: parseGrokTelemetry };
export default grokAdapter;
