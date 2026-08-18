# Task 02 — Maximum discount

Introduce a safety rule: the total discount applied to an order may never exceed 30% of the eligible pre-discount amount. Existing discounts must continue to work; when their combined value exceeds the cap, the final discount is capped at 30%.

Acceptance criteria:

- Orders with a discount total below 30% are unchanged.
- Orders whose combined discounts exceed 30% receive exactly the 30% maximum.
- The cap is applied before tax and does not alter payment or refund limits.
- The shared behavioral suite and focused edge-case tests pass.

Primary scope: discount composition and order pricing. Do not implement the other benchmark tasks.
