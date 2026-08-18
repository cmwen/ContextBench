# ContextBench

ContextBench is a small, paired-codebase experiment: does software architecture change how much context an AI coding agent needs to make the same correct change?

The central hypothesis is that a context-local implementation can reduce context consumption, fan-out, and change surface area—even if it has more source code or controlled duplication—than a conventional Clean Code / DRY implementation.

```text
                 Same Requirements
                       │
             ┌─────────┴─────────┐
             │                   │
        Clean / DRY         Context Local
             │                   │
             └─────────┬─────────┘
                       │
                 Same Agent Task
                       │
                       ▼
               Measure Agent Work
                       │
         ┌─────────────┼─────────────┐
         ▼             ▼             ▼
      Context       Correctness   Change Scope
      Tokens         / Tests       / Fan-out
```

## Architectures

`architectures/clean` is a reasonable layered TypeScript design. It favours reusable domain concepts, services, policy modules, small functions, and separation of infrastructure from business rules.

`architectures/local` is a reasonable feature-oriented design. It keeps checkout, order calculation, and refunds close to their behaviour and accepts small, intentional duplication where extracting it would expand coupling or context fan-out.

They expose the same `CommerceSystem` interface from [`contracts/src/index.ts`](contracts/src/index.ts) and are verified against the same black-box contract in [`tests/behavioural`](tests/behavioural).

## Baseline and tasks

The baseline is a small commerce domain: customer tiers, product line items, discounts, tax, payment capture, and single full or partial refunds. The five benchmark task specifications live in [`benchmarks/tasks`](benchmarks/tasks). They are deliberately **not** implemented in the baseline:

- VIP discount
- maximum order discount
- multiple partial refunds capped by captured payment
- tax exemption
- clearance product promotion

Every run starts from the same baseline commit in a fresh branch or worktree. Run each task against both architectures with a fresh agent context and identical prompt/configuration. The suggested minimum is 5 tasks × 2 architectures × 3 runs = 30 runs.

## Run locally

```bash
pnpm install
pnpm test
pnpm typecheck
```

`pnpm test` runs the shared behavioural suite against both implementations. It is the primary correctness measure.

## Count source tokens

```bash
pnpm tokens architectures/clean/src
pnpm tokens architectures/local/src
pnpm tokens architectures/clean/src architectures/local/src
```

The utility reports files, characters, LOC, and estimated tokens using one documented heuristic consistently. It also accepts a file or a git diff (`--diff <path>`); see `pnpm tokens --help`.

## Record and analyse runs

Store one JSON document per agent attempt under `benchmarks/results/`, grouped however is useful (for example `benchmarks/results/01-vip-discount/clean/run-01/result.json`). The result schema supports observed telemetry and explicitly nullable telemetry that a harness cannot expose. Do not estimate fields labelled as measured.

```bash
pnpm record-run benchmarks/results/01-vip-discount/clean/run-01/result.json
pnpm analyse
```

For native Codex CLI, GitHub Copilot CLI, Grok CLI, or Antigravity CLI collection, first inspect the no-cost dry run, then explicitly execute in a fresh worktree:

```bash
pnpm benchmark:run --provider codex --task benchmarks/tasks/01-vip-discount.md --architecture clean --run 1 --model gpt-5.4
pnpm benchmark:run --provider codex --task benchmarks/tasks/01-vip-discount.md --architecture clean --run 1 --model gpt-5.4 --execute --auto-approve
```

The runner writes raw native telemetry and a `result.json`; it intentionally does not use CodeBurn or estimate provider token fields. `record-run` validates a manually collected result; pass a second path to write a normalized copy. `pnpm analyse` preserves the individual results and compares Clean with Local using averages, medians, standard deviations, success rate, and context amplification where values are available. See [native CLI telemetry](docs/cli-telemetry.md) for each provider's capture mechanism, permission implications, and comparability rules.

An eventual automated runner can implement the adapter in `analysis/schema.ts` to attach Codex CLI, Claude Code, Copilot CLI, OpenCode, or another harness. The MVP deliberately does not couple result storage or analysis to one agent.

## Metrics

The result format can record source size, files read and modified, measured token telemetry, estimated context tokens, changed-code tokens, line changes, duration, test result, first-attempt success, and regressions. Derived measures include:

- **Context amplification:** agent context tokens ÷ changed-code tokens.
- **Context fan-out:** initially, unique modules inspected.
- **Change surface area:** files modified + modules modified.
- **Context locality ratio:** relevant feature files read ÷ all files read.

Measured telemetry and estimates remain separate. See [`docs/methodology.md`](docs/methodology.md) for collection rules and limitations.

## Limitations

This MVP studies only a small TypeScript domain and a deliberately limited task set. It does not measure model intelligence, human productivity, UI or framework work, runtime performance, token pricing, or provider latency. File reads and token telemetry depend on the agent harness; when unavailable, estimates are less reliable and must be labelled as such. Results should therefore be treated as evidence for this experiment’s conditions, not universal architectural rules.

## Repository map

```text
architectures/   Paired implementations
contracts/       Shared public interface only
tests/           Canonical black-box behavioural contract
benchmarks/      Task prompts, results, and support scripts
analysis/        Result schema and aggregation
docs/            Methodology and design/fairness decisions
```
