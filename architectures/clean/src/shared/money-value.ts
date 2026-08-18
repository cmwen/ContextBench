import { nonNegativeCents } from './validators.js';
export class Money {
  readonly cents: number;
  constructor(cents: number) { this.cents = nonNegativeCents(cents, 'Money'); }
  add(other: Money): Money { return new Money(this.cents + other.cents); }
  subtract(other: Money): Money { if (other.cents > this.cents) throw new Error('Money cannot become negative'); return new Money(this.cents - other.cents); }
  percentage(bps: number): Money { return new Money(Math.round(this.cents * bps / 10000)); }
  equals(other: Money): boolean { return this.cents === other.cents; }
}
