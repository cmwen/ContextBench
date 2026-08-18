import type { CalculateOrderInput, OrderTotal } from './order.types.js';
import { basisPointsOfCents, multiplyCents, percentageOfCents } from './money.js';
import { validateOrderRequest } from './order.validation.js';
import { customerDiscountPercent } from '../customers/customer.js';

export function calculateOrderTotal(input: CalculateOrderInput): OrderTotal {
  validateOrderRequest(input);
  let subtotalCents = 0;
  for (const item of input.items) {
    const line = multiplyCents(item.unitPriceCents, item.quantity);
    subtotalCents += line;
  }
  const tierDiscountCents = percentageOfCents(subtotalCents, customerDiscountPercent(input.customer));
  const codeDiscountCents = input.discountCode === 'SAVE10' ? percentageOfCents(subtotalCents, 10) : 0;
  const discountCents = tierDiscountCents + codeDiscountCents;
  const taxableCents = subtotalCents - discountCents;
  const taxRateBps = input.taxRateBps ?? 1000;
  const taxCents = basisPointsOfCents(taxableCents, taxRateBps);
  return { subtotalCents, discountCents, taxableCents, taxCents, totalCents: taxableCents + taxCents };
}
