import type { OrderRequest } from '@contextbench/contracts';

/** Baseline discount rules: premium and the reusable SAVE10 promotion are additive. */
export class DiscountPolicy {
  calculate(request: OrderRequest, subtotalCents: number): number {
    let discount = request.customer.tier === 'premium' ? Math.round(subtotalCents * 500 / 10000) : 0;
    if (request.discountCode === 'SAVE10') discount += Math.round(subtotalCents * 1000 / 10000);
    return discount;
  }
}
