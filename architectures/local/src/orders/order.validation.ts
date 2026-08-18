import type { CalculateOrderInput } from './order.types.js';
import { assertCents } from './money.js';

export function validateOrderRequest(request: CalculateOrderInput): void {
  if (!request || !request.customer?.id) throw new Error('Customer is required');
  if (request.customer.tier !== 'standard' && request.customer.tier !== 'premium') throw new Error('Unknown customer tier');
  if (!Array.isArray(request.items) || request.items.length === 0) throw new Error('Order must contain at least one item');
  if (request.discountCode !== undefined && request.discountCode !== 'SAVE10') throw new Error('Unknown discount code');
  if (request.taxRateBps !== undefined && (!Number.isSafeInteger(request.taxRateBps) || request.taxRateBps < 0)) throw new Error('Tax rate must be a non-negative integer');
  for (const item of request.items) {
    if (!item.productId || !item.name.trim()) throw new Error('Each item requires a product id and name');
    if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) throw new Error('Quantity must be a positive integer');
    assertCents(item.unitPriceCents, 'Unit price');
  }
}
