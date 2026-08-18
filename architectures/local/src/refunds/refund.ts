import type { RefundRequest, RefundResult } from '../orders/order.types.js';
import { PaymentRegister, type PaymentRecord } from '../payments/payment.js';

export type CapturedPayment = PaymentRecord;

/** Refunds are deliberately local to this feature. Baseline policy permits one refund per order. */
export class RefundLedger {
  private readonly payments = new PaymentRegister();

  recordPayment(payment: CapturedPayment): void { this.payments.capture(payment); }

  refund(request: RefundRequest): RefundResult { return this.payments.refund(request); }
}
