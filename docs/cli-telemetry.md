# Native CLI telemetry

ContextBench collects token measurements from each coding CLI's own structured output or OpenTelemetry export. It does not use CodeBurn, a billing screen, or a proxy. All four currently supported CLIs expose a native per-run mechanism, so a second collector would add an unnecessary source of disagreement.

The runner writes the raw provider output under `benchmarks/results/<task>/<architecture>/run-<n>/raw/` and copies only the reported values into `result.json`. A `null` value means the provider did not expose that field for that attempt. It is never a zero or an estimate.

## Run a benchmark

Start with a no-cost command check:

```bash
pnpm benchmark:run \
  --provider codex \
  --task benchmarks/tasks/01-vip-discount.md \
  --architecture clean \
  --run 1 \
  --model gpt-5.4
```

Add `--execute --auto-approve` only when ready to invoke the selected agent:

```bash
pnpm benchmark:run \
  --provider codex \
  --task benchmarks/tasks/01-vip-discount.md \
  --architecture clean \
  --run 1 \
  --model gpt-5.4 \
  --execute --auto-approve
```

Without `--workdir`, the runner creates a detached worktree under `.contextbench/worktrees/`, based on `HEAD` or `--baseline <commit>`. It stores the resolved baseline SHA, CLI version, model, agent exit status, test exit status, changed paths, and raw telemetry with the result. `--cleanup` removes only a runner-created worktree after collection. A supplied `--workdir` must already be an isolated baseline worktree.

`--auto-approve` is deliberately required with `--execute`: non-interactive coding agents need permission to edit and test code. The setting maps to each provider's own unattended mode and can execute tools inside the benchmark worktree. Review your local sandbox, network policy, and CLI configuration before using it.

The runner executes `pnpm install --offline --frozen-lockfile` if the worktree has no dependencies, then `pnpm test`. It does not make test correctness depend on parsing a human-readable final answer. It also flags changes outside `architectures/<selected architecture>/` as scope violations, which makes `firstAttemptSuccess` false even if the suite passes.

## Provider adapters

| Provider | Native source | Per-run correlation | Collected fields |
| --- | --- | --- | --- |
| Codex CLI | `codex exec --json` JSONL | provider thread ID | input, cached input, cache write when supplied, output, reasoning, total |
| GitHub Copilot CLI | local OpenTelemetry JSONL file | passed session UUID / `gen_ai.conversation.id` | input, cached input, output, reasoning when supplied |
| Grok CLI | external OTLP/HTTP JSON capture | passed session UUID | input, cached input, output, reasoning, total when supplied |
| Antigravity CLI | `agy --print --output-format stream-json` terminal result | returned conversation ID | input, cached input, output, reasoning, total when supplied |

### Codex CLI

The adapter runs `codex exec --json` and saves stdout as `raw/events.jsonl`. It takes the final `token_count.info.total_token_usage` record, falling back to `last_token_usage` if a total is absent. Codex documents `exec` as its non-interactive mode and `--json` as JSONL event output; `/status` is useful for an interactive spot-check but is not a machine-readable per-run input to the benchmark. See the [Codex CLI command documentation](https://learn.chatgpt.com/docs/developer-commands?surface=cli).

### GitHub Copilot CLI

The adapter sets `COPILOT_OTEL_FILE_EXPORTER_PATH=<raw>/otel.jsonl`, which makes Copilot write native OpenTelemetry data locally. It prefers the root `invoke_agent` span because it aggregates a task's model/tool work, then falls back to deduplicated `chat` spans. The session UUID supplied to `--session-id` is matched against `gen_ai.conversation.id` and older session/conversation attributes. Copilot requires `--allow-all-tools` for non-interactive tool use; the runner passes it only after `--auto-approve`. See the [Copilot CLI reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) and its [OpenTelemetry monitoring guide](https://docs.github.com/en/copilot/how-tos/copilot-cli/monitoring-with-opentelemetry).

### Grok CLI

The runner starts a loopback OTLP/HTTP JSON receiver and sets Grok's external OTel environment variables for the attempt. It retains each export in `raw/otlp.jsonl`, prefers API-request records, and only uses metric records if request logs are absent. Grok's OTel stream is documented as alpha, so the raw exports and `cliVersion` are essential for schema drift and reproducibility. See the [Grok Build monitoring guide](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/24-monitoring-usage.md).

### Antigravity CLI

The adapter runs headless print mode with `--output-format stream-json` and parses the terminal `result` event rather than TUI text. It uses the conversation ID returned by that event because the current CLI does not accept a new-session UUID in the command line. Antigravity documents structured print output and token usage in the [CLI changelog](https://antigravity.google/changelog?plan=free); the [statusline schema](https://antigravity.google/docs/cli/statusline) is a useful independent interactive check.

## Interpretation rules

- `inputTokens`, `cachedInputTokens`, `outputTokens`, and `reasoningTokens` keep provider semantics; ContextBench does not reclassify or subtract cache tokens.
- `totalTokensSource: "reported"` means the provider emitted a total. `"derived-from-reported-components"` means ContextBench summed only reported input and output components. Cache and reasoning values are not silently included in a derived total.
- `estimatedContextTokens` remains `null` for native CLI runs. It is reserved for a separately labelled, file-content estimate when no native data exists.
- Native CLI token telemetry does **not** currently provide a reliable audit trail of every file read for these four providers, so `filesRead` and `uniqueFilesRead` are `null`. Modified files come from the final Git diff.
- Keep raw files private if prompts, source paths, or model responses are sensitive. They are evidence for the metrics, not intended as a public transcript by default.

Before comparing providers or architectures, pin the CLI version and model, use the same baseline commit and task prompt, retain individual results, and report native missingness alongside averages.
