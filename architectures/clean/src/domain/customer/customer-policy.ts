import type { Customer } from '@contextbench/contracts';
import { requiredText } from '../../shared/validators.js';
export class CustomerPolicy {
  validate(customer: Customer): Customer {
    requiredText(customer.id, 'Customer id');
    if (customer.tier !== 'standard' && customer.tier !== 'premium') throw new Error('Unsupported customer tier');
    return customer;
  }
  premiumDiscountBps(customer: Customer): number { return customer.tier === 'premium' ? 500 : 0; }
}
