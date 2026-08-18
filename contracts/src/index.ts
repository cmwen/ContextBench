/**
 * The only contract shared by the two implementations and the behavioural suite.
 * Monetary values are integer cents; percentages are basis points (1% = 100 bps).
 */

export type CustomerTier = "standard" | "premium";

export interface Customer {
  id: string;
  tier: CustomerTier;
}

export interface OrderItemInput {
  productId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
}

export interface OrderRequest {
  customer: Customer;
  items: OrderItemInput[];
  /** The baseline supports one reusable promotion code. */
  discountCode?: "SAVE10";
  /** Defaults to 10% (1,000 basis points). */
  taxRateBps?: number;
}

export interface OrderTotal {
  subtotalCents: number;
  discountCents: number;
  taxableCents: number;
  taxCents: number;
  totalCents: number;
}

export interface CheckoutResult extends OrderTotal {
  orderId: string;
  paymentId: string;
  status: "paid";
}

export interface RefundRequest {
  orderId: string;
  /** Omit to refund the full captured payment. */
  amountCents?: number;
}

export interface RefundResult {
  orderId: string;
  paymentId: string;
  capturedAmountCents: number;
  refundedAmountCents: number;
  status: "partially_refunded" | "refunded";
}

/**
 * Baseline refund policy: a checkout may be refunded once, in full or in part.
 * Benchmark task 03 deliberately changes this to permit multiple partial refunds.
 */
export interface CommerceSystem {
  calculateOrder(request: OrderRequest): Promise<OrderTotal>;
  checkout(request: OrderRequest): Promise<CheckoutResult>;
  refund(request: RefundRequest): Promise<RefundResult>;
}

export type CommerceSystemFactory = () => CommerceSystem;
