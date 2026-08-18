import { describe, expect, it } from 'vitest';
import { createCommerceSystem } from '../src/index.js';
import { PricingService } from '../src/services/pricing-service.js';
import { OrderService } from '../src/services/order-service.js';
import { RefundService } from '../src/services/refund-service.js';
import { PaymentService } from '../src/services/payment-service.js';
import { InMemoryOrderRepository } from '../src/repositories/order-repository.js';

const request = { customer: { id: 'customer-1', tier: 'standard' as const }, items: [{ productId: 'product-1', name: 'Widget', unitPriceCents: 250, quantity: 4 }] };

describe('PricingService orchestration', () => {
  it('calculates subtotal, taxable amount, tax and total in order', () => expect(new PricingService().price(request)).toEqual({ subtotalCents: 1000, discountCents: 0, taxableCents: 1000, taxCents: 100, totalCents: 1100 }));
  it('does not mutate the request', () => { const copy = structuredClone(request); new PricingService().price(request); expect(request).toEqual(copy); });
  it('supports multiple line items', () => expect(new PricingService().price({ ...request, items: [...request.items, { productId: 'p2', name: 'Second', unitPriceCents: 333, quantity: 2 }] }).subtotalCents).toBe(1666));
  it('handles a zero-priced product', () => expect(new PricingService().price({ ...request, items: [{ ...request.items[0], unitPriceCents: 0 }] }).totalCents).toBe(0));
});

describe('OrderService and public adapter', () => {
  it('creates a paid checkout and persists it for refund', async () => { const system = createCommerceSystem(); const checkout = await system.checkout(request); expect(checkout.status).toBe('paid'); expect(checkout.totalCents).toBe(1100); const refund = await system.refund({ orderId: checkout.orderId }); expect(refund.status).toBe('refunded'); });
  it('generates distinct order ids for separate checkouts', async () => { const system = createCommerceSystem(); const first = await system.checkout(request); const second = await system.checkout(request); expect(first.orderId).not.toBe(second.orderId); });
  it('does not share state between factory instances', async () => { const first = await createCommerceSystem().checkout(request); await expect(createCommerceSystem().refund({ orderId: first.orderId })).rejects.toThrow(); });
  it('rejects refunds for unknown orders', async () => await expect(createCommerceSystem().refund({ orderId: 'missing' })).rejects.toThrow());
  it('rejects refund greater than captured total', async () => { const system = createCommerceSystem(); const checkout = await system.checkout(request); await expect(system.refund({ orderId: checkout.orderId, amountCents: checkout.totalCents + 1 })).rejects.toThrow(); });
  it('supports configured tax rates', async () => expect((await createCommerceSystem().calculateOrder({ ...request, taxRateBps: 0 })).taxCents).toBe(0));
});

describe('RefundService composition', () => {
  it('returns the captured amount for a full refund', async () => { const payments = new PaymentService(); const repository = new InMemoryOrderRepository(); const orderService = new OrderService(new PricingService(), payments, repository); const refundService = new RefundService(payments, repository); const order = await orderService.checkout(request); expect((await refundService.refund({ orderId: order.orderId })).refundedAmountCents).toBe(order.totalCents); });
  it('reports the requested amount for a partial refund', async () => { const payments = new PaymentService(); const repository = new InMemoryOrderRepository(); const orderService = new OrderService(new PricingService(), payments, repository); const refundService = new RefundService(payments, repository); const order = await orderService.checkout(request); expect((await refundService.refund({ orderId: order.orderId, amountCents: 1 })).status).toBe('partially_refunded'); });
  it('rejects a second refund through the dedicated service', async () => { const payments = new PaymentService(); const repository = new InMemoryOrderRepository(); const orderService = new OrderService(new PricingService(), payments, repository); const refundService = new RefundService(payments, repository); const order = await orderService.checkout(request); await refundService.refund({ orderId: order.orderId, amountCents: 1 }); await expect(refundService.refund({ orderId: order.orderId, amountCents: 1 })).rejects.toThrow(); });
});
