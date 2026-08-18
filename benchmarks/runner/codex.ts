import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { CliAdapter, CliCommand, CliRunRequest, NativeTokenTelemetry } from "./types.ts";

const fileName = "events.jsonl";
const empty = (path: string): NativeTokenTelemetry => ({
  inputTokens: null, cachedInputTokens: null, cacheWriteTokens: null,
  outputTokens: null, reasoningTokens: null, totalTokens: null,
  totalTokensSource: null, providerSessionId: null, model: null,
  rawTelemetryPaths: [path],
});

function number(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
  if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value)) return Number(value);
  return null;
}
function usage(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function metric(value: Record<string, unknown>, ...keys: string[]): number | null {
  for (const key of keys) { const n = number(value[key]); if (n !== null) return n; }
  return null;
}

export function parseCodexTelemetry(rawDirectory: string, expectedSessionId = ""): NativeTokenTelemetry {
  const path = join(rawDirectory, fileName);
  const result = empty(path);
  if (!existsSync(path)) return result;
  let selected: Record<string, unknown> | null = null;
  let fallback: Record<string, unknown> | null = null;
  try {
    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
      if (!line.trim()) continue;
      let event: unknown; try { event = JSON.parse(line); } catch { continue; }
      const root = usage(event); if (!root) continue;
      const info = usage(root.info) ?? usage(usage(root.payload)?.info) ?? usage(root.usage);
      const directUsage = usage(root.usage);
      const type = root.type ?? usage(root.payload)?.type;
      if (type === "token_count" || info?.total_token_usage || info?.last_token_usage || directUsage) {
        if (info?.total_token_usage) selected = usage(info.total_token_usage);
        if (info?.last_token_usage) fallback = usage(info.last_token_usage);
        if (directUsage && !selected) selected = directUsage;
      }
      if (!selected && root.total_token_usage) selected = usage(root.total_token_usage);
      if (root.thread_id) result.providerSessionId = String(root.thread_id);
      const model = root.model ?? usage(root.turn_context)?.model;
      if (model) result.model = String(model);
    }
  } catch { return result; }
  if (expectedSessionId && !result.providerSessionId) result.providerSessionId = expectedSessionId;
  const u = selected ?? fallback;
  if (!u) return result;
  result.inputTokens = metric(u, "input_tokens", "inputTokens");
  result.cachedInputTokens = metric(u, "cached_input_tokens", "cache_read_input_tokens", "cachedInputTokens");
  result.cacheWriteTokens = metric(u, "cache_creation_input_tokens", "cache_write_input_tokens", "cache_write_tokens", "cacheWriteTokens");
  result.outputTokens = metric(u, "output_tokens", "outputTokens");
  result.reasoningTokens = metric(u, "reasoning_output_tokens", "reasoning_tokens", "reasoningTokens");
  result.totalTokens = metric(u, "total_tokens", "totalTokens");
  if (result.totalTokens !== null) result.totalTokensSource = "reported";
  else if (result.inputTokens !== null || result.outputTokens !== null) {
    result.totalTokens = (result.inputTokens ?? 0) + (result.outputTokens ?? 0);
    result.totalTokensSource = "derived-from-reported-components";
  }
  return result;
}

export const codexAdapter: CliAdapter = {
  id: "codex",
  buildCommand: buildCodexCommand,
  parseTelemetry: parseCodexTelemetry,
};
export function buildCodexCommand(request: CliRunRequest): CliCommand {
  return {
    executable: "codex",
    args: [
      "exec",
      "--json",
      "--cd", request.workdir,
      // Codex CLI rejects --sandbox when --approve-for-me is supplied; the
      // latter already routes approvals through the workspace-write policy.
      ...(request.autoApprove ? ["--approve-for-me"] : []),
      ...(request.model ? ["--model", request.model] : []),
      request.prompt,
    ],
    environment: { ...process.env },
  };
}
export default codexAdapter;
