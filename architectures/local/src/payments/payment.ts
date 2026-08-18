import type { RefundRequest, RefundResult } from '../orders/order.types.js';

export interface PaymentRecord { id: string; orderId: string; capturedCents: number; }

interface PaymentState extends PaymentRecord { refunded: boolean; }

/** In-memory payment state is deliberately scoped to this architecture's checkout process. */
export class PaymentRegister {
  private readonly records = new Map<string, PaymentState>();

  capture(payment: PaymentRecord): void { this.records.set(payment.id, { ...payment, refunded: false }); }

  refund(request: RefundRequest): RefundResult {
    const payment = [...this.records.values()].find((entry) => entry.orderId === request.orderId);
    if (!payment) throw new Error(`Unknown order: ${request.orderId}`);
    if (payment.refunded) throw new Error('Payment has already been refunded');
    const amount = request.amountCents ?? payment.capturedCents;
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Refund amount must be a positive integer in cents');
    if (amount > payment.capturedCents) throw new Error('Refund exceeds captured payment');
    payment.refunded = true;
    return { orderId: payment.orderId, paymentId: payment.id, capturedAmountCents: payment.capturedCents, refundedAmountCents: amount, status: amount === payment.capturedCents ? 'refunded' : 'partially_refunded' };
  }
}
