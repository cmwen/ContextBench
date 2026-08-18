import { describe, expect, it } from 'vitest';
import { DiscountPolicy } from '../src/policies/discount-policy.js';
import { TaxPolicy } from '../src/policies/tax-policy.js';
import { CustomerPolicy } from '../src/domain/customer/customer-policy.js';
import { ProductPolicy } from '../src/domain/product/product-policy.js';
import { OrderLifecyclePolicy } from '../src/domain/order/order-lifecycle.js';

const item = { productId: 'p', name: 'Thing', unitPriceCents: 999, quantity: 3 };
const standard = { customer: { id: 'c', tier: 'standard' as const }, items: [item] };
const premium = { customer: { id: 'c', tier: 'premium' as const }, items: [item] };

describe('DiscountPolicy', () => {
  it('does not discount standard orders without a code', () => expect(new DiscountPolicy().calculate(standard, 2997)).toBe(0));
  it('applies five percent to premium subtotal', () => expect(new DiscountPolicy().calculate(premium, 2997)).toBe(150));
  it('applies SAVE10 to a standard subtotal', () => expect(new DiscountPolicy().calculate({ ...standard, discountCode: 'SAVE10' }, 2997)).toBe(300));
  it('adds premium and SAVE10 rates independently with rounding', () => expect(new DiscountPolicy().calculate({ ...premium, discountCode: 'SAVE10' }, 101)).toBe(15));
  it.each([0, 1, 10, 10000])('returns zero for standard subtotal %i', subtotal => expect(new DiscountPolicy().calculate(standard, subtotal)).toBe(0));
});

describe('TaxPolicy', () => {
  it('uses ten percent by default', () => expect(new TaxPolicy().calculate(standard, 101)).toBe(10));
  it.each([[0, 0], [100, 1000], [101, 1000], [100, 500], [999, 2000]])('uses configured tax rate %i bps', (amount, rate) => expect(new TaxPolicy().calculate({ ...standard, taxRateBps: rate }, amount)).toBe(Math.round(amount * rate / 10000)));
  it.each([-1, 1.2, Number.NaN])('rejects invalid tax rate %s', rate => expect(() => new TaxPolicy().calculate({ ...standard, taxRateBps: rate }, 100)).toThrow());
});

describe('CustomerPolicy and ProductPolicy', () => {
  it('validates both supported tiers', () => {
    const policy = new CustomerPolicy(); expect(policy.validate(standard.customer)).toBe(standard.customer); expect(policy.validate(premium.customer)).toBe(premium.customer);
    expect(policy.premiumDiscountBps(standard.customer)).toBe(0); expect(policy.premiumDiscountBps(premium.customer)).toBe(500);
  });
  it('rejects an empty customer id and unknown tier', () => {
    const policy = new CustomerPolicy(); expect(() => policy.validate({ id: '', tier: 'standard' })).toThrow(); expect(() => policy.validate({ id: 'x', tier: 'other' as never })).toThrow();
  });
  it('validates product fields and computes line totals', () => {
    const policy = new ProductPolicy(); expect(policy.lineTotal(item)).toBe(2997); expect(() => policy.lineTotal({ ...item, quantity: 0 })).toThrow(); expect(() => policy.lineTotal({ ...item, unitPriceCents: -1 })).toThrow();
  });
});

describe('OrderLifecyclePolicy', () => {
  const policy = new OrderLifecyclePolicy();
  it('allows paid to either refund state', () => { expect(policy.transition('paid', 'partially_refunded')).toBe('partially_refunded'); expect(policy.transition('paid', 'refunded')).toBe('refunded'); });
  it('keeps a partial state stable', () => expect(policy.transition('partially_refunded', 'partially_refunded')).toBe('partially_refunded'));
  it('rejects transitions out of refunded', () => expect(() => policy.transition('refunded', 'paid')).toThrow());
  it('rejects completing a later transition after partial refund', () => expect(() => policy.transition('partially_refunded', 'refunded')).toThrow());
});
