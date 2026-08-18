# Architecture and fairness decisions

## Shared observable contract

Both packages export `createCommerceSystem`, which creates an isolated in-memory `CommerceSystem`. Its types live in `contracts/`; the contract package contains no business implementation. The public operations are order calculation, checkout, and refund.

Money uses integer cents. Percentages use basis points. Each discount is calculated from the order subtotal and rounded to cents, the discounts are summed, and tax is applied to the discounted subtotal. This rule is intentionally specified in black-box tests rather than shared implementation code.

The baseline customer tiers are `standard` and `premium`. Premium customers receive an existing 5% discount, and `SAVE10` is an existing 10% promotion. The baseline permits exactly one refund—full or partial—for a captured checkout. Those choices leave the benchmark tasks meaningful: VIP, discount caps, multiple partial refunds, tax exemption, and clearance promotion are absent.

## Clean / DRY implementation

The Clean package should use conventional domain, policy, service, repository, and shared-value-object boundaries. Extracting repeated calculations is appropriate when it reduces ordinary maintenance cost. The architecture is not intended to be a caricature: dependencies should be useful and names should remain direct.

## Context-local implementation

The Local package should group code by the behaviour that changes together: checkout, order calculation, and refunds. It may duplicate compact validation or money calculations across feature boundaries when a shared utility would create wider feature coupling. It should still make invariants explicit and remain suitable for normal review.

## Fairness guardrails

Both implementations have the same public API, data representation, rounding rules, persistence lifetime, validation behaviour, and black-box tests. Neither implementation imports business logic from the other, and no task-specific extension may be added to baseline code. Changes that alter these boundaries or could materially affect the benchmark must be documented here with their rationale.
