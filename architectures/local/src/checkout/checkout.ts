import { calculateOrderTotal } from '../orders/order.js';
import type { CalculateOrderInput, CheckoutResult, CommerceSystem, RefundRequest, RefundResult } from './checkout.types.js';
import { RefundLedger } from '../refunds/refund.js';

export class LocalCommerce implements CommerceSystem {
  private readonly payments = new RefundLedger();
  private sequence = 0;

  async calculateOrder(input: CalculateOrderInput) { return calculateOrderTotal(input); }

  async checkout(input: CalculateOrderInput): Promise<CheckoutResult> {
    const total = calculateOrderTotal(input);
    const paymentId = `payment-${++this.sequence}`;
    const orderId = `order-${this.sequence}`;
    this.payments.recordPayment({ id: paymentId, orderId, capturedCents: total.totalCents });
    return { ...total, orderId, paymentId, status: 'paid' };
  }

  async refund(request: RefundRequest): Promise<RefundResult> {
    return this.payments.refund(request);
  }
}

export function createCommerceSystem(): CommerceSystem { return new LocalCommerce(); }
