import type { CheckoutResult } from '@contextbench/contracts';
import type { Payment } from '../services/payment-service.js';
import type { OrderRepositoryPort, OrderRecord } from './order-repository-port.js';
export interface StoredOrder { result: CheckoutResult; payment: Payment }
export class InMemoryOrderRepository implements OrderRepositoryPort {
  private readonly orders = new Map<string, StoredOrder>();
  save(order: OrderRecord): void { this.orders.set(order.result.orderId, order); }
  find(id: string): StoredOrder | undefined { return this.orders.get(id); }
  get(id: string): StoredOrder | undefined { return this.find(id); }
}
