import type { CheckoutResult } from '@contextbench/contracts';
import type { Payment } from '../services/payment-service.js';
export interface OrderRecord { result: CheckoutResult; payment: Payment }
export interface OrderRepositoryPort { save(record: OrderRecord): void; find(orderId: string): OrderRecord | undefined; }
