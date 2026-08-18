import { beforeEach, describe, expect, it } from 'vitest';
import { createCommerceSystem } from '../src/index.js';
import { PaymentRegister } from '../src/payments/payment.js';
import { RefundLedger } from '../src/refunds/refund.js';

const order = { customer: { id: 'customer-1', tier: 'standard' as const }, items: [{ productId: 'sku', name: 'Book', unitPriceCents: 2500, quantity: 2 }] };

describe('checkout and payment lifecycle', () => {
  let system: ReturnType<typeof createCommerceSystem>;
  beforeEach(() => { system = createCommerceSystem(); });
  it('returns a paid checkout with captured total', async () => {
    const result = await system.checkout(order);
    expect(result.status).toBe('paid');
    expect(result.totalCents).toBe(5500);
    expect(result.orderId).toBeTruthy();
    expect(result.paymentId).toBeTruthy();
  });
  it('creates distinct IDs for distinct checkouts', async () => {
    const first = await system.checkout(order); const second = await system.checkout(order);
    expect(first.orderId).not.toBe(second.orderId); expect(first.paymentId).not.toBe(second.paymentId);
  });
  it('calculates without capturing a payment', async () => {
    const total = await system.calculateOrder(order);
    expect(total.totalCents).toBe(5500);
    await expect(system.refund({ orderId: 'order-1' })).rejects.toThrow('Unknown order');
  });
  it('supports a partial refund once', async () => {
    const checkout = await system.checkout(order);
    await expect(system.refund({ orderId: checkout.orderId, amountCents: 1000 })).resolves.toEqual({ orderId: checkout.orderId, paymentId: checkout.paymentId, capturedAmountCents: 5500, refundedAmountCents: 1000, status: 'partially_refunded' });
  });
  it('supports a full refund when amount is omitted', async () => {
    const checkout = await system.checkout(order);
    const refund = await system.refund({ orderId: checkout.orderId });
    expect(refund.status).toBe('refunded'); expect(refund.refundedAmountCents).toBe(5500);
  });
  it('rejects a second refund, including after a partial refund', async () => {
    const checkout = await system.checkout(order);
    await system.refund({ orderId: checkout.orderId, amountCents: 100 });
    await expect(system.refund({ orderId: checkout.orderId, amountCents: 100 })).rejects.toThrow('already');
  });
  it('rejects refunds greater than capture', async () => { const c = await system.checkout(order); await expect(system.refund({ orderId: c.orderId, amountCents: 5501 })).rejects.toThrow('exceeds'); });
  it('rejects zero and negative refunds', async () => { const c = await system.checkout(order); await expect(system.refund({ orderId: c.orderId, amountCents: 0 })).rejects.toThrow('positive'); await expect(system.refund({ orderId: c.orderId, amountCents: -1 })).rejects.toThrow('positive'); });
  it('keeps independent payment state per system instance', async () => { const first = await system.checkout(order); const other = createCommerceSystem(); await expect(other.refund({ orderId: first.orderId })).rejects.toThrow('Unknown order'); });
});

describe('payment register', () => {
  it('captures and refunds a payment directly', () => { const register = new PaymentRegister(); register.capture({ id: 'pay', orderId: 'ord', capturedCents: 100 }); expect(register.refund({ orderId: 'ord', amountCents: 40 }).status).toBe('partially_refunded'); });
  it('rejects duplicate payment IDs by replacing local state', () => { const register = new PaymentRegister(); register.capture({ id: 'pay', orderId: 'a', capturedCents: 100 }); register.capture({ id: 'pay', orderId: 'b', capturedCents: 200 }); expect(register.refund({ orderId: 'b' }).capturedAmountCents).toBe(200); });
  it('does not permit an unknown order', () => expect(() => new PaymentRegister().refund({ orderId: 'missing' })).toThrow('Unknown order'));
});

describe('refund ledger', () => {
  it('keeps refund state scoped by order', () => { const ledger = new RefundLedger(); ledger.recordPayment({ id: 'p1', orderId: 'o1', capturedCents: 10 }); ledger.recordPayment({ id: 'p2', orderId: 'o2', capturedCents: 20 }); expect(ledger.refund({ orderId: 'o2' }).paymentId).toBe('p2'); });
  it('returns captured and refunded amounts for auditing', () => { const ledger = new RefundLedger(); ledger.recordPayment({ id: 'p', orderId: 'o', capturedCents: 99 }); expect(ledger.refund({ orderId: 'o', amountCents: 33 })).toMatchObject({ capturedAmountCents: 99, refundedAmountCents: 33 }); });
});
