import type { OrderRequest, OrderTotal } from '@contextbench/contracts';
import { DiscountPolicy } from '../policies/discount-policy.js';
import { TaxPolicy } from '../policies/tax-policy.js';
import { CustomerPolicy } from '../domain/customer/customer-policy.js';
import { ProductPolicy } from '../domain/product/product-policy.js';
import { Money } from '../shared/money-value.js';
export class PricingService {
  constructor(private readonly discounts = new DiscountPolicy(), private readonly taxes = new TaxPolicy(), private readonly customers = new CustomerPolicy(), private readonly products = new ProductPolicy()) {}
  price(request: OrderRequest): OrderTotal {
    this.customers.validate(request.customer);
    const subtotalCents = request.items.reduce((sum, item) => sum + this.products.lineTotal(item), 0);
    if (request.items.length === 0) throw new Error('Order must contain at least one item');
    const discountCents = this.discounts.calculate(request, subtotalCents);
    const taxableCents = new Money(subtotalCents).subtract(new Money(discountCents)).cents;
    const taxCents = this.taxes.calculate(request, taxableCents);
    return { subtotalCents, discountCents, taxableCents, taxCents, totalCents: taxableCents + taxCents };
  }
}
