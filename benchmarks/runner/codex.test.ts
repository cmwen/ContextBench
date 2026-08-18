import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { codexAdapter, parseCodexTelemetry } from "./codex";

describe("codex adapter", () => {
  it("builds noninteractive JSONL command", () => {
    const command = codexAdapter.buildCommand({ prompt: "fix it", workdir: "/repo", model: "o3", sessionId: "run", rawDirectory: "/tmp/raw" });
    expect(command).toMatchObject({ executable: "codex", args: ["exec", "--json", "--cd", "/repo", "--model", "o3", "fix it"] });
  });
  it("uses the latest total token_count and ignores malformed lines", () => {
    const dir = mkdtempSync(join(tmpdir(), "contextbench-codex-")); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "events.jsonl"), [
      '{"type":"thread.started","thread_id":"thread-7"}',
      'not json',
      '{"type":"event_msg","payload":{"type":"token_count","info":{"total_token_usage":{"input_tokens":100,"cached_input_tokens":20,"output_tokens":10},"last_token_usage":{"input_tokens":1,"output_tokens":2}}}}',
      '{"type":"event_msg","payload":{"type":"token_count","info":{"total_token_usage":{"input_tokens":140,"cached_input_tokens":35,"output_tokens":18,"reasoning_output_tokens":4}}}}',
    ].join("\n"));
    expect(parseCodexTelemetry(dir, "run")).toMatchObject({ inputTokens: 140, cachedInputTokens: 35, outputTokens: 18, reasoningTokens: 4, totalTokens: 158, providerSessionId: "thread-7" });
  });
  it("reads usage from turn.completed events", () => {
    const dir = mkdtempSync(join(tmpdir(), "contextbench-codex-turn-")); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "events.jsonl"), JSON.stringify({ type: "turn.completed", usage: { input_tokens: 521577, cached_input_tokens: 481536, cache_write_input_tokens: 0, output_tokens: 9453, reasoning_output_tokens: 4658 } }));
    expect(parseCodexTelemetry(dir, "run")).toMatchObject({ inputTokens: 521577, cachedInputTokens: 481536, cacheWriteTokens: 0, outputTokens: 9453, reasoningTokens: 4658, totalTokens: 531030, totalTokensSource: "derived-from-reported-components" });
  });
});
