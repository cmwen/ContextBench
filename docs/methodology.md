# ContextBench methodology

ContextBench compares two behaviorally equivalent TypeScript implementations: a conventional layered/DRY implementation and a feature-local implementation. The benchmark is about the work an agent must do to change an existing codebase, not about runtime speed or line count alone.

## Experimental unit

One run is one agent attempting one task from a clean baseline of one architecture. Use the same task wording, baseline commit, model/configuration, and test command for both architectures. Start every run in a fresh branch or worktree; do not carry conversation, agent memory, or uncommitted changes between runs. The minimum planned sample is 5 tasks × 2 architectures × 3 runs.

Benchmark task markdown is a specification only. Baseline code must not contain the task changes.

## Measurements

Record raw observations in one JSON file under `benchmarks/results/` using the contracts in `analysis/schema.ts`. Provider telemetry is preferred; use `null` where unavailable. If telemetry is unavailable, estimate context from the source files actually inspected and label it `estimatedContextTokens`. The native collector and its provider-specific assumptions are documented in [CLI telemetry](cli-telemetry.md).

- `filesRead` and `uniqueFilesRead`: all read events and their unique paths.
- `filesModified`: files changed by the agent.
- `inputTokens`, `cachedInputTokens`, `outputTokens`, `totalTokens`: measured provider values when available.
- `estimatedContextTokens`: consistent source-content estimate when measured input is unavailable.
- `changedCodeTokens`, `linesAdded`, `linesRemoved`: calculate from the final diff.
- `testsPassed`, `firstAttemptSuccess`, and `regressionCount`: correctness outcomes. First-attempt success is false if a corrective prompt or fix is required.

Derived values include context amplification (`context tokens / changed code tokens`), context fan-out (`uniqueModulesInspected`), change surface area (modified files plus modified modules), and context locality ratio (`relevantFeatureFiles / uniqueFilesRead`). Mark a feature's primary files before runs so the locality denominator is not chosen after seeing results.

## Run recording

The core runner is intentionally agent-neutral. A provider adapter may populate `AgentRunResult` with file events and telemetry, then combine it with task outcome fields through `fromAgentRun`. Manual imports can write the same JSON shape when an agent does not expose events. Never fabricate token telemetry. The bundled `pnpm benchmark:run` adapters collect only native Codex, Copilot, Grok, and Antigravity CLI telemetry; they do not involve CodeBurn.

Aggregate stored results with `pnpm analyse`; pass an alternate results directory as its first argument when needed. Use `pnpm tokens architectures/clean/src` and the equivalent local command for source-size snapshots. The token utility uses the dependency-free character-4 heuristic consistently; it reports files, characters, LOC, and estimated tokens.

Here is a complete manually recorded result (replace the measured values with `null` when the harness cannot expose them):

```json
{
  "task": "01-vip-discount",
  "architecture": "clean",
  "run": 1,
  "agent": "codex",
  "model": "configured-model",
  "filesRead": 14,
  "uniqueFilesRead": 11,
  "filesModified": 5,
  "modulesModified": 4,
  "inputTokens": null,
  "cachedInputTokens": null,
  "outputTokens": null,
  "totalTokens": null,
  "estimatedContextTokens": 9200,
  "changedCodeTokens": 410,
  "linesAdded": 28,
  "linesRemoved": 6,
  "testsPassed": true,
  "testsFailed": 0,
  "firstAttemptSuccess": true,
  "regressionCount": 0,
  "durationMs": null,
  "uniqueModulesInspected": 6,
  "relevantFeatureFiles": ["architectures/clean/src/policies/discount-policy.ts"]
}
```

Validate it with `pnpm record-run path/to/run.json`. To write a normalized copy, append a destination path. For diff token estimates, use `pnpm tokens --diff path/to/change.diff` or `pnpm tokens --git-diff`.

## Fairness and limitations

Keep implementations plausible and maintainable. Do not optimize either architecture for these five known tasks, and do not refactor one architecture to resemble the other during a run. Random model variance, prompt interpretation, hidden provider caching, and imperfect file-event capture can affect results. Small samples do not establish a universal architectural law; report individual runs alongside averages, medians, and standard deviations.
