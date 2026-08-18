export type CustomerTier = 'standard' | 'premium';

export interface Customer {
  id: string;
  name?: string;
  tier?: CustomerTier;
}
