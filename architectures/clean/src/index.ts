import type { CommerceSystem } from '@contextbench/contracts';
import { DiscountPolicy } from './policies/discount-policy.js';
import { TaxPolicy } from './policies/tax-policy.js';
import { PricingService } from './services/pricing-service.js';
import { PaymentService } from './services/payment-service.js';
import { OrderService } from './services/order-service.js';
import { RefundService } from './services/refund-service.js';
import { InMemoryOrderRepository } from './repositories/order-repository.js';

export type { CommerceSystem, CheckoutResult, Customer, OrderRequest, OrderTotal, RefundRequest, RefundResult } from '@contextbench/contracts';

/** Public adapter wiring the clean, layered application services. */
export function createCommerceSystem(): CommerceSystem {
  const pricing = new PricingService(new DiscountPolicy(), new TaxPolicy());
  const payments = new PaymentService();
  const repository = new InMemoryOrderRepository();
  const orders = new OrderService(pricing, payments, repository);
  const refunds = new RefundService(payments, repository);
  return {
    calculateOrder: request => orders.calculateOrder(request),
    checkout: request => orders.checkout(request),
    refund: request => refunds.refund(request),
  };
}

export const createCleanCommerceSystem = createCommerceSystem;
export const createSystem = createCommerceSystem;
