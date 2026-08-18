import type { OrderRequest } from '@contextbench/contracts';
export class TaxPolicy {
  calculate(request: OrderRequest, taxableCents: number): number {
    const rate = request.taxRateBps ?? 1000;
    if (!Number.isInteger(rate) || rate < 0) throw new Error('Tax rate must be a non-negative integer');
    return Math.round(taxableCents * rate / 10000);
  }
}
