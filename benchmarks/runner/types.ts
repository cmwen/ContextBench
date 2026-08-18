/** Native, provider-produced token data retained alongside every benchmark result. */
export interface NativeTokenTelemetry {
  inputTokens: number | null;
  cachedInputTokens: number | null;
  cacheWriteTokens: number | null;
  outputTokens: number | null;
  reasoningTokens: number | null;
  /** A provider-reported total, or a sum of reported input/output components. */
  totalTokens: number | null;
  totalTokensSource: "reported" | "derived-from-reported-components" | null;
  providerSessionId: string | null;
  model: string | null;
  rawTelemetryPaths: string[];
}

export interface CliCommand {
  executable: string;
  args: string[];
  environment: NodeJS.ProcessEnv;
}

export interface CliRunRequest {
  prompt: string;
  workdir: string;
  model?: string;
  sessionId: string;
  rawDirectory: string;
  /** Local OTLP/HTTP collector started by the runner for providers that need it. */
  otelEndpoint?: string;
  /**
   * Explicitly opt into each CLI's unattended tool-execution mode. Benchmark
   * worktrees make that safer, but the runner never enables it implicitly.
   */
  autoApprove?: boolean;
}

export interface CliAdapter {
  id: "codex" | "copilot" | "grok" | "antigravity";
  buildCommand(request: CliRunRequest): CliCommand;
  parseTelemetry(rawDirectory: string, expectedSessionId: string): NativeTokenTelemetry;
}
