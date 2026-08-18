/** Integer-cent arithmetic kept beside order calculation to make rounding explicit. */
export function assertCents(value: number, label = 'Money'): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label} must be a non-negative integer in cents`);
  return value;
}

export function multiplyCents(unitCents: number, quantity: number): number {
  assertCents(unitCents, 'Unit price');
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new Error('Quantity must be a positive integer');
  return assertCents(unitCents * quantity, 'Line total');
}

export function percentageOfCents(totalCents: number, percentage: number): number {
  assertCents(totalCents, 'Subtotal');
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) throw new Error('Percentage must be between 0 and 100');
  return Math.round(totalCents * percentage / 100);
}

export function basisPointsOfCents(totalCents: number, basisPoints: number): number {
  assertCents(totalCents, 'Taxable amount');
  if (!Number.isSafeInteger(basisPoints) || basisPoints < 0) throw new Error('Tax rate must be a non-negative integer');
  return Math.round(totalCents * basisPoints / 10000);
}
