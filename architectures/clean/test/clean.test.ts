import { describe, expect, it } from 'vitest';
import { createCommerceSystem } from '../src/index.js';

const request = (overrides = {}) => ({ customer: { id: 'c-1', tier: 'premium' as const }, items: [{ productId: 'p-1', name: 'Notebook', unitPriceCents: 1000, quantity: 2 }], ...overrides });

describe('clean commerce application services', () => {
  it('prices premium and SAVE10 discounts before tax', async () => {
    const total = await createCommerceSystem().calculateOrder({ ...request(), discountCode: 'SAVE10' });
    expect(total).toEqual({ subtotalCents: 2000, discountCents: 300, taxableCents: 1700, taxCents: 170, totalCents: 1870 });
  });
  it('rejects empty orders', async () => {
    await expect(createCommerceSystem().calculateOrder({ ...request(), items: [] })).rejects.toThrow();
  });
  it('permits one bounded partial refund and rejects a second', async () => {
    const system = createCommerceSystem(); const checkout = await system.checkout(request());
    const refund = await system.refund({ orderId: checkout.orderId, amountCents: 500 });
    expect(refund.status).toBe('partially_refunded');
    await expect(system.refund({ orderId: checkout.orderId, amountCents: 500 })).rejects.toThrow();
  });
});
