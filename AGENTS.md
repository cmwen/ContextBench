# ContextBench contributor guide

ContextBench is an experiment, so experimental fairness is a product requirement.

- Do not refactor either architecture to resemble the other. `clean` is deliberately layered and DRY-oriented; `local` is deliberately organised around cohesive feature slices.
- Maintain behavioural equivalence. The shared suite in `tests/behavioural/` is the canonical contract; update it before changing a common observable behaviour.
- Do not implement any change described in `benchmarks/tasks/` in the baseline. Those files are prompts for later, clean-baseline benchmark runs.
- Do not optimise baseline code specifically for the known benchmark tasks. Add ordinary domain behaviour only when it is needed by the canonical contract.
- Avoid unnecessary production dependencies. The benchmark should measure architecture, not framework or library behaviour.
- Preserve money as integer cents and percentage rates as basis points. Keep rounding rules explicit.
- Keep architecture-specific tests inside the relevant architecture, and shared black-box tests in `tests/behavioural/`.
- Record an architectural decision in `docs/architecture.md` when it could materially influence context cost, coupling, or change scope. Explain the fairness rationale.
- Treat result JSON as experimental data: never silently replace or fabricate telemetry. Use `null` where the harness did not expose a measurement.
- Native CLI telemetry is retained as raw evidence under each result's `raw/` directory. Do not add a proxy, billing dashboard, or CodeBurn-derived token value to a native result; use the provider fields or `null`.

Before submitting a baseline change, run `pnpm test` and `pnpm typecheck`.
