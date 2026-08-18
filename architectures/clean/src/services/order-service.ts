import type { CheckoutResult, OrderRequest, OrderTotal } from '@contextbench/contracts';
import { PricingService } from './pricing-service.js';
import { PaymentService } from './payment-service.js';
import { InMemoryOrderRepository } from '../repositories/order-repository.js';
export class OrderService {
  private sequence = 0;
  constructor(private readonly pricing: PricingService, private readonly payments: PaymentService, private readonly orders: InMemoryOrderRepository) {}
  async calculateOrder(request: OrderRequest): Promise<OrderTotal> {
    return this.pricing.price(request);
  }

  async checkout(request: OrderRequest): Promise<CheckoutResult> {
    const total = this.pricing.price(request); const payment = this.payments.capture(total.totalCents);
    const result = { ...total, orderId: `order-${++this.sequence}`, paymentId: payment.paymentId, status: 'paid' as const };
    this.orders.save({ result, payment });
    return result;
  }
}
