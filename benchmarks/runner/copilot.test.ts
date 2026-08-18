import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copilotAdapter, parseCopilotTelemetry } from "./copilot";

describe("copilot adapter", () => {
  it("builds a prompt command and configures the native OTel exporter", () => {
    const command = copilotAdapter.buildCommand({ prompt: "fix it", workdir: "/repo", model: "gpt-5", sessionId: "run", rawDirectory: "/tmp/raw" });
    expect(command.executable).toBe("copilot");
    expect(command.args).toEqual(["-p", "fix it", "--session-id", "run", "--output-format", "json", "--model", "gpt-5"]);
    expect(command.environment.COPILOT_OTEL_FILE_EXPORTER_PATH).toBe("/tmp/raw/otel.jsonl");
  });
  it("prefers a correlated invoke_agent aggregate over child chat spans", () => {
    const dir = mkdtempSync(join(tmpdir(), "contextbench-copilot-")); mkdirSync(dir, { recursive: true });
    const span = (name: string, id: string, attrs: Record<string, unknown>) => ({ name, spanId: id, attributes: Object.entries(attrs).map(([key, value]) => ({ key, value: { intValue: String(value) } })) });
    writeFileSync(join(dir, "otel.jsonl"), JSON.stringify({ resourceSpans: [{ scopeSpans: [{ spans: [
      span("chat", "chat-1", { "session.id": "other", "gen_ai.usage.input_tokens": 900, "gen_ai.usage.output_tokens": 90 }),
      span("chat", "chat-2", { "session.id": "run-9", "gen_ai.usage.input_tokens": 40, "gen_ai.usage.output_tokens": 8 }),
      span("invoke_agent", "agent-1", { "session.id": "run-9", "gen_ai.request.model": "gpt-5", "gen_ai.usage.input_tokens": 100, "gen_ai.usage.cache_read_input_tokens": 25, "gen_ai.usage.output_tokens": 20 }),
    ] }] }] }));
    expect(parseCopilotTelemetry(dir, "run-9")).toMatchObject({ inputTokens: 100, cachedInputTokens: 25, outputTokens: 20, totalTokens: 120, providerSessionId: "run-9", model: "gpt-5" });
  });
  it("aggregates current Copilot chat spans and reasoning telemetry", () => {
    const dir = mkdtempSync(join(tmpdir(), "contextbench-copilot-")); mkdirSync(dir, { recursive: true });
    const span = (id: string, input: number, cached: number, output: number, reasoning: number) => ({
      name: "chat auto",
      spanId: id,
      attributes: {
        "gen_ai.operation.name": "chat",
        "gen_ai.conversation.id": "conversation-1",
        "gen_ai.request.model": "auto",
        "gen_ai.response.model": "gpt-5-mini",
        "gen_ai.usage.input_tokens": input,
        "gen_ai.usage.cache_read.input_tokens": cached,
        "gen_ai.usage.output_tokens": output,
        "gen_ai.reasoning.output_tokens": reasoning,
      },
    });
    writeFileSync(join(dir, "otel.jsonl"), JSON.stringify({ resourceSpans: [{ scopeSpans: [{ spans: [span("chat-1", 100, 25, 20, 5), span("chat-2", 40, 10, 8, 2)] }] }] }));
    expect(parseCopilotTelemetry(dir, "run-9")).toMatchObject({ inputTokens: 140, cachedInputTokens: 35, outputTokens: 28, reasoningTokens: 7, totalTokens: 168, providerSessionId: "conversation-1", model: "gpt-5-mini" });
  });
});
