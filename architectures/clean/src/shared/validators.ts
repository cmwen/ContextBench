import { ValidationError } from './domain-error.js';
export function requiredText(value: string, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new ValidationError(`${field} is required`);
  return value;
}
export function nonNegativeCents(value: number, field: string): number {
  if (!Number.isInteger(value) || value < 0) throw new ValidationError(`${field} must be non-negative cents`);
  return value;
}
export function positiveQuantity(value: number): number {
  if (!Number.isInteger(value) || value <= 0) throw new ValidationError('Quantity must be a positive integer');
  return value;
}
