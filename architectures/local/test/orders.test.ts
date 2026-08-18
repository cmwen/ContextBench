import { describe, expect, it } from 'vitest';
import { calculateOrderTotal } from '../src/orders/order.js';
import { basisPointsOfCents, multiplyCents, percentageOfCents } from '../src/orders/money.js';
import { customerDiscountPercent, validateCustomer } from '../src/customers/customer.js';

const item = (unitPriceCents = 1000, quantity = 1) => ({ productId: 'p-1', name: 'Widget', unitPriceCents, quantity });
const request = (overrides: Record<string, unknown> = {}) => ({ customer: { id: 'c-1', tier: 'standard' as const }, items: [item()], ...overrides });

describe('local order calculation', () => {
  it('calculates a standard order with default tax', async () => {
    expect(calculateOrderTotal(request())).toEqual({ subtotalCents: 1000, discountCents: 0, taxableCents: 1000, taxCents: 100, totalCents: 1100 });
  });
  it('sums quantities into the subtotal', () => {
    expect(calculateOrderTotal(request({ items: [item(1250, 2), { ...item(300, 3), productId: 'p-2' }] })).subtotalCents).toBe(3400);
  });
  it('applies premium discount before tax', () => {
    const result = calculateOrderTotal(request({ customer: { id: 'c-1', tier: 'premium' } }));
    expect(result).toEqual({ subtotalCents: 1000, discountCents: 50, taxableCents: 950, taxCents: 95, totalCents: 1045 });
  });
  it('applies SAVE10 to the subtotal', () => {
    expect(calculateOrderTotal(request({ discountCode: 'SAVE10' }))).toMatchObject({ discountCents: 100, taxableCents: 900, taxCents: 90, totalCents: 990 });
  });
  it('adds premium and SAVE10 discounts', () => {
    expect(calculateOrderTotal(request({ customer: { id: 'c-1', tier: 'premium' }, discountCode: 'SAVE10' }))).toMatchObject({ discountCents: 150, taxableCents: 850, taxCents: 85, totalCents: 935 });
  });
  it('rounds each discount independently', () => {
    const result = calculateOrderTotal(request({ items: [item(101, 1)], customer: { id: 'c-1', tier: 'premium' }, discountCode: 'SAVE10' }));
    expect(result.discountCents).toBe(10 + 5);
  });
  it('accepts a custom tax rate', () => {
    expect(calculateOrderTotal(request({ taxRateBps: 875 }))).toMatchObject({ taxCents: 88, totalCents: 1088 });
  });
  it('supports zero tax', () => expect(calculateOrderTotal(request({ taxRateBps: 0 }))).toMatchObject({ taxCents: 0, totalCents: 1000 }));
  it('rejects a missing customer', () => expect(() => calculateOrderTotal(request({ customer: undefined } as never))).toThrow('Customer is required'));
  it('rejects an empty item list', () => expect(() => calculateOrderTotal(request({ items: [] }))).toThrow('at least one item'));
  it('rejects missing item names', () => expect(() => calculateOrderTotal(request({ items: [{ ...item(), name: ' ' }] }))).toThrow('product id and name'));
  it('rejects zero quantities', () => expect(() => calculateOrderTotal(request({ items: [item(100, 0)] }))).toThrow('positive integer'));
  it('rejects fractional quantities', () => expect(() => calculateOrderTotal(request({ items: [item(100, 1.5)] }))).toThrow('positive integer'));
  it('rejects negative prices', () => expect(() => calculateOrderTotal(request({ items: [item(-1)] }))).toThrow('Unit price'));
  it('rejects unknown promotion codes', () => expect(() => calculateOrderTotal(request({ discountCode: 'OTHER' }))).toThrow('Unknown discount'));
  it('rejects negative tax rates', () => expect(() => calculateOrderTotal(request({ taxRateBps: -1 }))).toThrow('Tax rate'));
  it('allows a zero-priced item', () => expect(calculateOrderTotal(request({ items: [item(0)] }))).toMatchObject({ subtotalCents: 0, totalCents: 0 }));
});

describe('local money helpers', () => {
  it('multiplies cents by quantity', () => expect(multiplyCents(125, 4)).toBe(500));
  it('rounds percentage results', () => expect(percentageOfCents(101, 10)).toBe(10));
  it('rounds basis-point results', () => expect(basisPointsOfCents(101, 1000)).toBe(10));
  it.each([NaN, Infinity, -1, 1.2])('rejects invalid cents %p', (value) => expect(() => percentageOfCents(value as number, 1)).toThrow('Subtotal'));
  it('rejects invalid percentages', () => { expect(() => percentageOfCents(100, -1)).toThrow(); expect(() => percentageOfCents(100, 101)).toThrow(); });
  it('rejects invalid basis points', () => expect(() => basisPointsOfCents(100, -1)).toThrow());
});

describe('customer rules', () => {
  it('validates standard and premium customers', () => { expect(() => validateCustomer({ id: 'a', tier: 'standard' })).not.toThrow(); expect(() => validateCustomer({ id: 'b', tier: 'premium' })).not.toThrow(); });
  it('returns only the baseline premium discount', () => { expect(customerDiscountPercent({ id: 'a', tier: 'standard' })).toBe(0); expect(customerDiscountPercent({ id: 'b', tier: 'premium' })).toBe(5); });
  it('rejects blank IDs', () => expect(() => validateCustomer({ id: ' ', tier: 'standard' })).toThrow('Customer'));
  it('rejects unknown tiers', () => expect(() => validateCustomer({ id: 'a', tier: 'vip' as never })).toThrow('tier'));
});
