/** Machine-readable benchmark result contracts.
 *
 * Agent telemetry is deliberately optional: runners must use null when a
 * provider does not expose a measurement rather than inventing a value.
 */
export type Architecture = "clean" | "local";

export interface AgentRunResult {
  filesRead?: string[];
  filesModified?: string[];
  inputTokens?: number | null;
  cachedTokens?: number | null;
  outputTokens?: number | null;
  totalTokens?: number | null;
  reasoningTokens?: number | null;
  cacheWriteTokens?: number | null;
  durationMs?: number | null;
}

export interface BenchmarkResult {
  task: string;
  architecture: Architecture;
  run: number;
  agent: string;
  model: string;
  /** Null when the provider did not expose trustworthy file-read events. */
  filesRead: number | null;
  uniqueFilesRead: number | null;
  filesModified: number | null;
  inputTokens: number | null;
  cachedInputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  reasoningTokens?: number | null;
  cacheWriteTokens?: number | null;
  estimatedContextTokens: number | null;
  changedCodeTokens: number | null;
  linesAdded: number | null;
  linesRemoved: number | null;
  testsPassed: boolean;
  testsFailed?: number | null;
  firstAttemptSuccess: boolean;
  regressionCount: number | null;
  durationMs: number | null;
  providerSessionId?: string | null;
  rawTelemetryPaths?: string[];
  tokenTelemetrySource?: "native-cli" | "manual-import" | "estimated";
  totalTokensSource?: "reported" | "derived-from-reported-components" | null;
  /** Reproducibility and audit details emitted by the native CLI runner. */
  baselineCommit?: string;
  cliVersion?: string | null;
  autoApprove?: boolean;
  agentExitCode?: number | null;
  testExitCode?: number | null;
  changedFiles?: string[];
  scopeViolations?: string[];
  /** Optional annotations used for locality/fan-out analysis. */
  relevantFeatureFiles?: string[];
  uniqueModulesInspected?: number | null;
  modulesModified?: number | null;
}

export function fromAgentRun(
  partial: Omit<BenchmarkResult, "filesRead" | "uniqueFilesRead" | "filesModified" | "inputTokens" | "cachedInputTokens" | "outputTokens" | "totalTokens" | "reasoningTokens" | "cacheWriteTokens" | "durationMs">,
  telemetry: AgentRunResult = {},
): BenchmarkResult {
  const filesRead = telemetry.filesRead;
  const filesModified = telemetry.filesModified;
  return {
    ...partial,
    filesRead: filesRead?.length ?? null,
    uniqueFilesRead: filesRead ? new Set(filesRead).size : null,
    filesModified: filesModified?.length ?? null,
    inputTokens: telemetry.inputTokens ?? null,
    cachedInputTokens: telemetry.cachedTokens ?? null,
    outputTokens: telemetry.outputTokens ?? null,
    totalTokens: telemetry.totalTokens ?? null,
    reasoningTokens: telemetry.reasoningTokens ?? null,
    cacheWriteTokens: telemetry.cacheWriteTokens ?? null,
    durationMs: telemetry.durationMs ?? null,
  };
}
