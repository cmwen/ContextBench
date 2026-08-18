import { describe, expect, it } from 'vitest';
import { createCommerceSystem } from '../src/index.js';
import { PricingService } from '../src/services/pricing-service.js';

const system = () => createCommerceSystem();
const base = {
  customer: { id: 'customer', tier: 'standard' as const },
  items: [{ productId: 'product', name: 'Product', unitPriceCents: 100, quantity: 1 }],
};

describe('pricing contract matrix', () => {
  it.each([
    [1, 1], [2, 2], [3, 3], [4, 4], [5, 5], [6, 6], [7, 7], [8, 8], [9, 9], [10, 10],
    [11, 11], [12, 12], [13, 13], [14, 14], [15, 15], [16, 16], [17, 17], [18, 18], [19, 19], [20, 20],
    [21, 21], [22, 22], [23, 23], [24, 24], [25, 25], [26, 26], [27, 27], [28, 28], [29, 29], [30, 30],
  ])('prices one item of %i cents as %i cents before tax', async (price, subtotal) => {
    const result = await system().calculateOrder({ ...base, items: [{ ...base.items[0], unitPriceCents: price }] });
    expect(result.subtotalCents).toBe(subtotal); expect(result.taxableCents).toBe(subtotal); expect(result.taxCents).toBe(Math.round(subtotal / 10));
  });
  it.each([
    [1, 1, 1], [2, 1, 2], [1, 2, 2], [3, 2, 6], [5, 3, 15], [7, 4, 28], [11, 5, 55], [13, 6, 78], [17, 7, 119], [19, 8, 152],
    [23, 9, 207], [29, 10, 290], [31, 11, 341], [37, 12, 444], [41, 13, 533], [43, 14, 602], [47, 15, 705], [53, 16, 848],
    [59, 17, 1003], [61, 18, 1098], [67, 19, 1273], [71, 20, 1420], [73, 21, 1533], [79, 22, 1738], [83, 23, 1909], [89, 24, 2136],
  ])('multiplies unit price %i by quantity %i', async (price, quantity, expected) => {
    expect((await system().calculateOrder({ ...base, items: [{ ...base.items[0], unitPriceCents: price, quantity }] })).subtotalCents).toBe(expected);
  });
  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])('supports explicit tax rate %i percent', async rate => {
    const result = await system().calculateOrder({ ...base, taxRateBps: rate * 100 }); expect(result.taxCents).toBe(rate);
  });
  it.each([
    [100, 5, 5], [101, 5, 5], [102, 5, 5], [109, 5, 5], [110, 5, 6], [111, 5, 6], [199, 5, 10], [200, 5, 10], [201, 5, 10],
    [100, 10, 10], [101, 10, 10], [105, 10, 11], [109, 10, 11], [110, 10, 11], [111, 10, 11], [149, 10, 15], [150, 10, 15],
  ])('rounds discount subtotal %i at %i percent to %i cents', async (subtotal, rate, expected) => {
    const request = { ...base, customer: { id: 'customer', tier: rate === 5 ? 'premium' as const : 'standard' as const }, discountCode: rate === 10 ? 'SAVE10' as const : undefined, items: [{ ...base.items[0], unitPriceCents: subtotal }] };
    expect((await system().calculateOrder(request)).discountCents).toBe(expected);
  });
});

describe('request validation matrix', () => {
  it.each(['', ' ', '\t', '\n'])('rejects customer id %j', async id => await expect(system().calculateOrder({ ...base, customer: { ...base.customer, id } })).rejects.toThrow());
  it.each(['', ' ', '\t'])('rejects product id %j', async productId => await expect(system().calculateOrder({ ...base, items: [{ ...base.items[0], productId }] })).rejects.toThrow());
  it.each(['', ' ', '\t'])('rejects product name %j', name => expect(() => new PricingService().price({ ...base, items: [{ ...base.items[0], name }] })).toThrow());
  it.each([-1, -2, -100, -999, 0.5, 1.1, Number.NaN, Number.POSITIVE_INFINITY])('rejects unit price %s', unitPriceCents => expect(() => new PricingService().price({ ...base, items: [{ ...base.items[0], unitPriceCents }] })).toThrow());
  it.each([0, -1, -2, 0.5, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('rejects quantity %s', quantity => expect(() => new PricingService().price({ ...base, items: [{ ...base.items[0], quantity }] })).toThrow());
  it.each([-1, -10, 0.5, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('rejects tax basis points %s', taxRateBps => expect(() => new PricingService().price({ ...base, taxRateBps })).toThrow());
  it('rejects no items before attempting payment', async () => await expect(system().checkout({ ...base, items: [] })).rejects.toThrow());
});

describe('checkout and refund contract matrix', () => {
  it.each([1, 10, 100, 999, 10000])('captures total for %i cent products', async unitPriceCents => { const result = await system().checkout({ ...base, items: [{ ...base.items[0], unitPriceCents }] }); expect(result.totalCents).toBe(unitPriceCents + Math.round(unitPriceCents / 10)); });
  it.each([1, 2, 3, 4, 5, 10])('refunds exactly %i cents from a sufficiently large checkout', async amountCents => { const instance = system(); const result = await instance.checkout({ ...base, items: [{ ...base.items[0], unitPriceCents: 100 }] }); const refund = await instance.refund({ orderId: result.orderId, amountCents }); expect(refund.refundedAmountCents).toBe(amountCents); });
  it.each([0, -1, 1001, 1101])('rejects invalid refund amount %i', async amountCents => { const instance = system(); const result = await instance.checkout({ ...base, items: [{ ...base.items[0], unitPriceCents: 100 }] }); await expect(instance.refund({ orderId: result.orderId, amountCents })).rejects.toThrow(); });
  it('uses full captured amount when refund amount is omitted', async () => { const instance = system(); const result = await instance.checkout(base); const refund = await instance.refund({ orderId: result.orderId }); expect(refund.refundedAmountCents).toBe(result.totalCents); expect(refund.status).toBe('refunded'); });
  it('returns identifiers needed by a payment reconciliation system', async () => { const instance = system(); const result = await instance.checkout(base); expect(result.orderId).toEqual(expect.any(String)); expect(result.paymentId).toEqual(expect.any(String)); const refund = await instance.refund({ orderId: result.orderId }); expect(refund.orderId).toBe(result.orderId); expect(refund.paymentId).toBe(result.paymentId); });
});
