import type { Customer } from '../customer/customer.js';
import type { Product } from '../product/product.js';

export interface OrderItem { product: Product; quantity: number; lineTotalCents: number }
export interface Order {
  id: string;
  customer: Customer;
  items: OrderItem[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  paymentId?: string;
  status: 'pending' | 'paid' | 'refunded' | 'partially_refunded';
}
