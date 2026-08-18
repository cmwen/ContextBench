export const percentOf = (amountCents: number, percent: number): number =>
  Math.round(amountCents * percent / 100);

export const assertNonNegative = (amountCents: number, name = 'amount'): void => {
  if (!Number.isInteger(amountCents) || amountCents < 0) throw new Error(`${name} must be a non-negative integer in cents`);
};
