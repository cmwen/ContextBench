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
  durationMs?: number | null;
}

export interface BenchmarkResult {
  task: string;
  architecture: Architecture;
  run: number;
  agent: string;
  model: string;
  filesRead: number;
  uniqueFilesRead: number;
  filesModified: number;
  inputTokens: number | null;
  cachedInputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  estimatedContextTokens: number | null;
  changedCodeTokens: number | null;
  linesAdded: number | null;
  linesRemoved: number | null;
  testsPassed: boolean;
  testsFailed?: number;
  firstAttemptSuccess: boolean;
  regressionCount: number;
  durationMs: number | null;
  /** Optional annotations used for locality/fan-out analysis. */
  relevantFeatureFiles?: string[];
  uniqueModulesInspected?: number | null;
  modulesModified?: number | null;
}

export function fromAgentRun(
  partial: Omit<BenchmarkResult, "filesRead" | "uniqueFilesRead" | "filesModified" | "inputTokens" | "cachedInputTokens" | "outputTokens" | "totalTokens" | "durationMs">,
  telemetry: AgentRunResult = {},
): BenchmarkResult {
  const filesRead = telemetry.filesRead ?? [];
  const filesModified = telemetry.filesModified ?? [];
  return {
    ...partial,
    filesRead: filesRead.length,
    uniqueFilesRead: new Set(filesRead).size,
    filesModified: filesModified.length,
    inputTokens: telemetry.inputTokens ?? null,
    cachedInputTokens: telemetry.cachedTokens ?? null,
    outputTokens: telemetry.outputTokens ?? null,
    totalTokens: telemetry.totalTokens ?? null,
    durationMs: telemetry.durationMs ?? null,
  };
}
