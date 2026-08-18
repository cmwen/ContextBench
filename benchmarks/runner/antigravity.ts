import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { CliAdapter, CliCommand, CliRunRequest, NativeTokenTelemetry } from "./types.ts";

export function buildAntigravityCommand(request: CliRunRequest): CliCommand {
  // Antigravity's command tools otherwise default to its scratch directory,
  // even when the CLI process cwd is the benchmark clone.
  const args = ["-p", request.prompt, "--output-format", "stream-json", "--add-dir", request.workdir];
  if (request.autoApprove) args.push("--dangerously-skip-permissions");
  if (request.model) args.push("--model", request.model);
  return { executable: "agy", args, environment: { ...process.env } };
}
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const n = (v: unknown): number | null => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : typeof v === "string" && /^\d+(?:\.\d+)?$/.test(v) ? Number(v) : null;
function find(obj: Record<string, unknown>, keys: string[]): number | null { for (const key of keys) { const value = obj[key]; const result = n(value); if (result !== null) return result; } return null; }
function id(obj: Record<string, unknown>): string | null { for (const k of ["session_id", "sessionId", "conversation_id", "conversationId", "conversationId"]) if (typeof obj[k] === "string") return obj[k] as string; return null; }

export function parseAntigravityTelemetry(rawDirectory: string, expectedSessionId: string): NativeTokenTelemetry {
  const paths = existsSync(rawDirectory) ? readdirSync(rawDirectory).filter(f => f.endsWith(".jsonl") || f.endsWith(".json")).map(f => join(rawDirectory, f)) : [];
  const events: Record<string, unknown>[] = [];
  for (const path of paths) for (const line of readFileSync(path, "utf8").split(/\r?\n/)) { if (!line.trim()) continue; try { const v = JSON.parse(line); if (record(v)) events.push(v); } catch { /* raw stream can include non-JSON lines */ } }
  const candidates: { event: Record<string, unknown>; usage: Record<string, unknown>; session: string | null }[] = [];
  const visit = (v: unknown, inherited: string | null = null) => {
    if (Array.isArray(v)) return v.forEach(x => visit(x, inherited));
    if (!record(v)) return;
    const session = id(v) ?? inherited;
    const u = record(v.usage) ? v.usage : record(v.tokenUsage) ? v.tokenUsage : record(v.tokens) ? v.tokens : v;
    const has = ["input_tokens", "inputTokens", "output_tokens", "outputTokens", "cache_read_tokens", "cacheReadTokens"].some(k => n(u[k]) !== null);
    if (has && (!expectedSessionId || session === expectedSessionId || !session)) candidates.push({ event: v, usage: u, session });
    Object.values(v).forEach(x => visit(x, session));
  };
  events.forEach(e => visit(e));
  const terminal = candidates.filter(({ event }) => /result|complete|finished|done|terminal/i.test(String(event.type ?? event.event ?? event.status ?? event.kind ?? "")));
  const chosen = (terminal.length ? terminal : candidates).at(-1);
  const u = chosen?.usage;
  const input = u ? find(u, ["input_tokens", "inputTokens", "prompt_tokens", "promptTokens"]) : null;
  const output = u ? find(u, ["output_tokens", "outputTokens", "completion_tokens", "completionTokens"]) : null;
  const cache = u ? find(u, ["cache_read_tokens", "cacheReadTokens", "cached_input_tokens", "cachedInputTokens"]) : null;
  const reasoning = u ? find(u, ["reasoning_tokens", "reasoningTokens", "thinking_tokens", "thinkingTokens"]) : null;
  const reported = u ? find(u, ["total_tokens", "totalTokens"]) : null;
  const total = reported ?? (input === null && output === null ? null : (input ?? 0) + (output ?? 0));
  const model = chosen ? String(chosen.event.model ?? "") || null : null;
  const providerSessionId = chosen ? (chosen.session ?? id(chosen.event) ?? (expectedSessionId || null)) : (expectedSessionId || null);
  return { inputTokens: input, cachedInputTokens: cache, cacheWriteTokens: null, outputTokens: output, reasoningTokens: reasoning, totalTokens: total, totalTokensSource: reported !== null ? "reported" : total === null ? null : "derived-from-reported-components", providerSessionId, model, rawTelemetryPaths: paths };
}

export const antigravityAdapter: CliAdapter = { id: "antigravity", buildCommand: buildAntigravityCommand, parseTelemetry: parseAntigravityTelemetry };
export default antigravityAdapter;
