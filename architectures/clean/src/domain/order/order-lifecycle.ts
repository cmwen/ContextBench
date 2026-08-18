import { DomainError } from '../../shared/domain-error.js';
export type OrderLifecycle = 'paid' | 'partially_refunded' | 'refunded';
export class OrderLifecyclePolicy {
  transition(current: OrderLifecycle, next: OrderLifecycle): OrderLifecycle {
    if (current === 'refunded') throw new DomainError('A refunded order cannot change state', 'INVALID_ORDER_STATE');
    if (current === 'partially_refunded' && next !== 'partially_refunded') throw new DomainError('A partial refund may not be refunded again', 'INVALID_ORDER_STATE');
    return next;
  }
}
