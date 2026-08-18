import type { Customer } from '../orders/order.types.js';

export function validateCustomer(customer: Customer): void {
  if (!customer?.id || !customer.id.trim()) throw new Error('Customer is required');
  if (customer.tier !== 'standard' && customer.tier !== 'premium') throw new Error('Unknown customer tier');
}

export function customerDiscountPercent(customer: Customer): number {
  validateCustomer(customer);
  return customer.tier === 'premium' ? 5 : 0;
}
