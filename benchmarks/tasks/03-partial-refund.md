# Task 03 — Multiple partial refunds

Support multiple partial refunds for a captured payment. The sum of all successful partial refunds must never exceed the captured amount. A full refund remains supported and must not permit any subsequent refund beyond the captured amount.

Acceptance criteria:

- Two or more partial refunds can succeed when their cumulative amount is within the captured payment.
- A refund that would exceed the remaining refundable amount is rejected without changing the already-refunded total.
- Full refunds and existing refund validation remain correct.
- The shared behavioral suite and focused refund tests pass.

Primary scope: payment capture state, refund validation, and order refund behavior. Do not implement the other benchmark tasks.
