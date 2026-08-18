import { describe, expect, it } from 'vitest';
import { PaymentService } from '../src/services/payment-service.js';
import { InMemoryOrderRepository } from '../src/repositories/order-repository.js';

describe('PaymentService', () => {
  it('captures a payment with a stable id and amount', () => {
    const service = new PaymentService(); const payment = service.capture(1234);
    expect(payment.paymentId).toMatch(/^payment-/); expect(payment.capturedAmountCents).toBe(1234); expect(payment.refunded).toBe(false);
  });
  it('creates unique payment ids', () => { const service = new PaymentService(); expect(service.capture(1).paymentId).not.toBe(service.capture(1).paymentId); });
  it('refunds a valid partial amount', () => { const service = new PaymentService(); const payment = service.capture(1000); expect(service.refund(payment.paymentId, 400)).toMatchObject({ capturedAmountCents: 1000, refunded: true }); });
  it.each([0, -1, 1001, 1.2])('rejects refund amount %s', amount => { const service = new PaymentService(); const payment = service.capture(1000); expect(() => service.refund(payment.paymentId, amount)).toThrow(); });
  it('rejects an unknown payment', () => expect(() => new PaymentService().refund('missing', 1)).toThrow());
  it('rejects a second refund even when funds remain', () => { const service = new PaymentService(); const payment = service.capture(1000); service.refund(payment.paymentId, 1); expect(() => service.refund(payment.paymentId, 999)).toThrow(); });
});

describe('InMemoryOrderRepository', () => {
  it('returns undefined for missing orders', () => expect(new InMemoryOrderRepository().find('missing')).toBeUndefined());
  it('stores and retrieves a record by order id', () => {
    const repository = new InMemoryOrderRepository(); const record = { result: { orderId: 'o', paymentId: 'p', status: 'paid' as const, subtotalCents: 1, discountCents: 0, taxableCents: 1, taxCents: 0, totalCents: 1 }, payment: { paymentId: 'p', capturedAmountCents: 1, refunded: false } };
    repository.save(record); expect(repository.find('o')).toBe(record); expect(repository.get('o')).toBe(record);
  });
  it('replaces a record with the same id', () => { const repository = new InMemoryOrderRepository(); const result = { orderId: 'o', paymentId: 'p', status: 'paid' as const, subtotalCents: 1, discountCents: 0, taxableCents: 1, taxCents: 0, totalCents: 1 }; const first = { result, payment: { paymentId: 'p', capturedAmountCents: 1, refunded: false } }; const second = { result, payment: { paymentId: 'p2', capturedAmountCents: 2, refunded: false } }; repository.save(first); repository.save(second); expect(repository.find('o')?.payment.capturedAmountCents).toBe(2); });
});
