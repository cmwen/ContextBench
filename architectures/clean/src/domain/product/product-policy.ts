import type { OrderItemInput } from '@contextbench/contracts';
import { nonNegativeCents, positiveQuantity, requiredText } from '../../shared/validators.js';
export class ProductPolicy {
  validate(item: OrderItemInput): void {
    requiredText(item.productId, 'Product id'); requiredText(item.name, 'Product name');
    nonNegativeCents(item.unitPriceCents, 'Unit price'); positiveQuantity(item.quantity);
  }
  lineTotal(item: OrderItemInput): number { this.validate(item); return item.unitPriceCents * item.quantity; }
}
