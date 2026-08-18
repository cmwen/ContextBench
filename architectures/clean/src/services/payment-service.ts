export interface Payment { paymentId: string; capturedAmountCents: number; refunded: boolean }
export class PaymentService {
  private sequence = 0;
  private readonly payments = new Map<string, Payment>();
  capture(capturedAmountCents: number): Payment {
    const payment = { paymentId: `payment-${++this.sequence}`, capturedAmountCents, refunded: false };
    this.payments.set(payment.paymentId, payment); return payment;
  }
  refund(paymentId: string, amountCents: number): Payment {
    const payment = this.payments.get(paymentId);
    if (!payment) throw new Error('Payment not found');
    if (payment.refunded) throw new Error('Payment has already been refunded');
    if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > payment.capturedAmountCents) throw new Error('Refund exceeds captured payment');
    payment.refunded = true; return payment;
  }
}
