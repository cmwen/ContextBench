# Task 04 — Tax-exempt customers

Add support for tax-exempt customers. A tax-exempt customer pays no tax, while discount calculations remain unchanged. The exemption applies only to tax calculation and must not alter subtotal, discount, payment, or refund semantics.

Acceptance criteria:

- A tax-exempt customer has a zero tax amount.
- Discounts are still calculated identically for exempt and taxable customers.
- Taxable customers and all existing tax rules are unchanged.
- The shared behavioral suite and focused tax tests pass.

Primary scope: customer tax status and tax calculation. Do not implement the other benchmark tasks.
