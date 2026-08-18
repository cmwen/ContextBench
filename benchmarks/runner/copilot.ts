import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { CliAdapter, CliCommand, CliRunRequest, NativeTokenTelemetry } from "./types.ts";

const fileName = "otel.jsonl";
const keys = {
  input: ["gen_ai.usage.input_tokens", "input_tokens", "inputTokens"],
  cached: ["gen_ai.usage.cache_read.input_tokens", "gen_ai.usage.cache_read_input_tokens", "cache_read_input_tokens", "cached_input_tokens", "cachedInputTokens"],
  output: ["gen_ai.usage.output_tokens", "output_tokens", "outputTokens"],
  reasoning: ["gen_ai.usage.reasoning.output_tokens", "gen_ai.usage.reasoning_tokens", "gen_ai.reasoning.output_tokens", "reasoning_tokens", "reasoningTokens"],
};
function base(path: string): NativeTokenTelemetry { return { inputTokens: null, cachedInputTokens: null, cacheWriteTokens: null, outputTokens: null, reasoningTokens: null, totalTokens: null, totalTokensSource: null, providerSessionId: null, model: null, rawTelemetryPaths: [path] }; }
function rec(v: unknown): Record<string, unknown> | null { return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null; }
function val(v: unknown): number | null { if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v; if (typeof v === "string" && /^\d+(?:\.\d+)?$/.test(v)) return Number(v); return null; }
function attributes(span: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}; const attrs = span.attributes;
  if (Array.isArray(attrs)) for (const item of attrs) { const a = rec(item); const key = a?.key; const value = rec(a?.value); if (typeof key === "string" && value) out[key] = value.stringValue ?? value.intValue ?? value.doubleValue ?? value.boolValue; }
  else if (rec(attrs)) Object.assign(out, attrs);
  return out;
}
function get(a: Record<string, unknown>, names: string[]): number | null { for (const n of names) { const x = val(a[n]); if (x !== null) return x; } return null; }
function spans(value: unknown): Record<string, unknown>[] { const r = rec(value); if (!r) return []; const self = typeof r.name === "string" && (r.type === "span" || r.attributes !== undefined) ? [r] : []; const direct = Array.isArray(r.spans) ? r.spans.flatMap((x) => rec(x) ? [x] : []) : []; const nested = ["resourceSpans", "scopeSpans"].flatMap((key) => Array.isArray(r[key]) ? r[key].flatMap((x) => spans(x)) : []); return [...self, ...direct, ...nested]; }

export function parseCopilotTelemetry(rawDirectory: string, expectedSessionId = ""): NativeTokenTelemetry {
  const path = join(rawDirectory, fileName); const result = base(path); if (!existsSync(path)) return result;
  const all: Record<string, unknown>[] = [];
  try { for (const line of readFileSync(path, "utf8").split(/\r?\n/)) { if (!line.trim()) continue; try { all.push(...spans(JSON.parse(line))); } catch { /* malformed exporter line */ } } } catch { return result; }
  const candidates = all.map((span) => ({ span, attrs: attributes(span) }));
  const sessionKeys = ["session.id", "session_id", "conversation.id", "conversation_id", "gen_ai.conversation.id"];
  const correlated = candidates.filter(({ attrs }) => !expectedSessionId || sessionKeys.some((k) => String(attrs[k] ?? "") === expectedSessionId));
  const aggregates = (correlated.length ? correlated : candidates).filter(({ span }) => String(span.name ?? "").toLowerCase() === "invoke_agent");
  const selected = aggregates[aggregates.length - 1];
  const source = selected ? [selected] : (correlated.length ? correlated : candidates).filter(({ span }) => {
    const name = String(span.name ?? "").toLowerCase();
    const operation = String(attributes(span)["gen_ai.operation.name"] ?? "").toLowerCase();
    return name === "chat" || name.startsWith("chat ") || operation === "chat";
  });
  const seen = new Set<string>(); let input = 0, cached = 0, output = 0, reasoning = 0; let hasInput = false, hasCached = false, hasOutput = false, hasReasoning = false;
  for (const { span, attrs } of source) { const id = String(span.spanId ?? span.span_id ?? ""); if (id && seen.has(id)) continue; if (id) seen.add(id); const i = get(attrs, keys.input); const c = get(attrs, keys.cached); const o = get(attrs, keys.output); const r = get(attrs, keys.reasoning); if (i !== null) { input += i; hasInput = true; } if (c !== null) { cached += c; hasCached = true; } if (o !== null) { output += o; hasOutput = true; } if (r !== null) { reasoning += r; hasReasoning = true; } result.providerSessionId = String(attrs["session.id"] ?? attrs.session_id ?? attrs["conversation.id"] ?? attrs.conversation_id ?? attrs["gen_ai.conversation.id"] ?? expectedSessionId) || null; result.model = String(attrs["gen_ai.response.model"] ?? attrs["gen_ai.request.model"] ?? attrs.model ?? "") || null; }
  const responseModel = candidates.map(({ attrs }) => attrs["gen_ai.response.model"]).find((value) => typeof value === "string" && value);
  if (responseModel) result.model = String(responseModel);
  result.inputTokens = hasInput ? input : null; result.cachedInputTokens = hasCached ? cached : null; result.outputTokens = hasOutput ? output : null; result.reasoningTokens = hasReasoning ? reasoning : null;
  if (hasInput || hasOutput) { result.totalTokens = input + output; result.totalTokensSource = "derived-from-reported-components"; }
  return result;
}
export function buildCopilotCommand(request: CliRunRequest): CliCommand {
  return {
    executable: "copilot",
    args: [
      "-p", request.prompt,
      "--session-id", request.sessionId,
      "--output-format", "json",
      ...(request.autoApprove ? ["--allow-all-tools"] : []),
      ...(request.model ? ["--model", request.model] : []),
    ],
    environment: { ...process.env, COPILOT_OTEL_FILE_EXPORTER_PATH: join(request.rawDirectory, fileName) },
  };
}
export const copilotAdapter: CliAdapter = { id: "copilot", buildCommand: buildCopilotCommand, parseTelemetry: parseCopilotTelemetry };
export default copilotAdapter;
