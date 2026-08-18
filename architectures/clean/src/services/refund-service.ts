import type { RefundRequest, RefundResult } from '@contextbench/contracts';
import { PaymentService } from './payment-service.js';
import { InMemoryOrderRepository } from '../repositories/order-repository.js';

/** A distinct application service keeps refund orchestration outside checkout. */
export class RefundService {
  constructor(private readonly payments: PaymentService, private readonly orders: InMemoryOrderRepository) {}

  async refund(request: RefundRequest): Promise<RefundResult> {
    const stored = this.orders.get(request.orderId);
    if (!stored) throw new Error('Order not found');

    const amountCents = request.amountCents ?? stored.payment.capturedAmountCents;
    const payment = this.payments.refund(stored.payment.paymentId, amountCents);
    return {
      orderId: stored.result.orderId,
      paymentId: payment.paymentId,
      capturedAmountCents: payment.capturedAmountCents,
      refundedAmountCents: amountCents,
      status: amountCents === payment.capturedAmountCents ? 'refunded' : 'partially_refunded',
    };
  }
}
