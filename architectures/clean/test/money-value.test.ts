import { describe, expect, it } from 'vitest';
import { Money } from '../src/shared/money-value.js';
import { nonNegativeCents, positiveQuantity, requiredText } from '../src/shared/validators.js';

describe('Money value object', () => {
  it.each([[0], [1], [99], [100], [1000000]])('accepts %i cents', cents => expect(new Money(cents).cents).toBe(cents));
  it.each([[-1], [1.5], [Number.NaN], [Number.POSITIVE_INFINITY]])('rejects invalid cents %s', cents => expect(() => new Money(cents)).toThrow());
  it('adds values without mutating either operand', () => {
    const left = new Money(120); const right = new Money(80); const sum = left.add(right);
    expect(sum.cents).toBe(200); expect(left.cents).toBe(120); expect(right.cents).toBe(80);
  });
  it('subtracts values and protects the invariant', () => {
    expect(new Money(100).subtract(new Money(40)).cents).toBe(60);
    expect(new Money(100).subtract(new Money(100)).cents).toBe(0);
    expect(() => new Money(40).subtract(new Money(100))).toThrow();
  });
  it.each([[100, 500, 5], [101, 500, 5], [99, 1000, 10], [1, 1000, 0]])('calculates percentage consistently', (amount, bps, expected) => {
    expect(new Money(amount).percentage(bps).cents).toBe(expected);
  });
  it('compares by value rather than identity', () => {
    expect(new Money(10).equals(new Money(10))).toBe(true);
    expect(new Money(10).equals(new Money(11))).toBe(false);
  });
});

describe('primitive validators', () => {
  it.each(['x', 'Product', ' customer '])('accepts text %s', value => expect(requiredText(value, 'field')).toBe(value));
  it.each(['', ' ', '\t', undefined, null])('rejects blank text %s', value => expect(() => requiredText(value as string, 'field')).toThrow());
  it.each([0, 1, 100, 100000])('accepts nonnegative cents %i', value => expect(nonNegativeCents(value, 'price')).toBe(value));
  it.each([-1, 0.1, Number.NaN])('rejects invalid cents %s', value => expect(() => nonNegativeCents(value, 'price')).toThrow());
  it.each([1, 2, 100])('accepts positive quantity %i', value => expect(positiveQuantity(value)).toBe(value));
  it.each([0, -1, 1.1, Number.NaN])('rejects invalid quantity %s', value => expect(() => positiveQuantity(value)).toThrow());
});
