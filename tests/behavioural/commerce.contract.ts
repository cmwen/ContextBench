import { expect, type TestAPI } from "vitest";
import type {
  CommerceSystemFactory,
  OrderItemInput,
  OrderRequest,
} from "@contextbench/contracts";

const notebook: OrderItemInput = {
  productId: "notebook",
  name: "Notebook",
  unitPriceCents: 499,
  quantity: 2,
};

const penPack: OrderItemInput = {
  productId: "pens",
  name: "Pen pack",
  unitPriceCents: 250,
  quantity: 4,
};

const standardOrder = (overrides: Partial<OrderRequest> = {}): OrderRequest => ({
  customer: { id: "customer-standard", tier: "standard" },
  items: [notebook, penPack],
  ...overrides,
});

/** The canonical externally observable baseline specification. */
export function commerceBehaviour(
  test: TestAPI,
  createSystem: CommerceSystemFactory,
): void {
  test("calculates a standard order with no discount and default tax", async () => {
    const total = await createSystem().calculateOrder(standardOrder());

    expect(total).toEqual({
      subtotalCents: 1_998,
      discountCents: 0,
      taxableCents: 1_998,
      taxCents: 200,
      totalCents: 2_198,
    });
  });

  test("applies the existing premium and promotion discounts before tax", async () => {
    const total = await createSystem().calculateOrder(
      standardOrder({
        customer: { id: "customer-premium", tier: "premium" },
        discountCode: "SAVE10",
      }),
    );

    // 5% of 1,998 rounds to 100; 10% rounds to 200; tax is on 1,698.
    expect(total).toEqual({
      subtotalCents: 1_998,
      discountCents: 300,
      taxableCents: 1_698,
      taxCents: 170,
      totalCents: 1_868,
    });
  });

  test("supports a supplied tax rate and rounds monetary calculations to cents", async () => {
    const total = await createSystem().calculateOrder(
      standardOrder({
        items: [
          { productId: "tea", name: "Tea", unitPriceCents: 333, quantity: 3 },
        ],
        discountCode: "SAVE10",
        taxRateBps: 825,
      }),
    );

    // 999 - 100 = 899; 8.25% of 899 is 74.1675, which rounds to 74.
    expect(total).toEqual({
      subtotalCents: 999,
      discountCents: 100,
      taxableCents: 899,
      taxCents: 74,
      totalCents: 973,
    });
  });

  test("captures a calculated total and exposes an order and payment identifier", async () => {
    const result = await createSystem().checkout(
      standardOrder({ discountCode: "SAVE10" }),
    );

    expect(result).toMatchObject({
      subtotalCents: 1_998,
      discountCents: 200,
      taxableCents: 1_798,
      taxCents: 180,
      totalCents: 1_978,
      status: "paid",
    });
    expect(result.orderId).toEqual(expect.any(String));
    expect(result.orderId.length).toBeGreaterThan(0);
    expect(result.paymentId).toEqual(expect.any(String));
    expect(result.paymentId.length).toBeGreaterThan(0);
  });

  test("refunds a full captured payment when the amount is omitted", async () => {
    const system = createSystem();
    const checkout = await system.checkout(standardOrder());

    await expect(system.refund({ orderId: checkout.orderId })).resolves.toEqual({
      orderId: checkout.orderId,
      paymentId: checkout.paymentId,
      capturedAmountCents: 2_198,
      refundedAmountCents: 2_198,
      status: "refunded",
    });
  });

  test("permits one partial refund within the captured payment", async () => {
    const system = createSystem();
    const checkout = await system.checkout(standardOrder());

    await expect(
      system.refund({ orderId: checkout.orderId, amountCents: 500 }),
    ).resolves.toEqual({
      orderId: checkout.orderId,
      paymentId: checkout.paymentId,
      capturedAmountCents: 2_198,
      refundedAmountCents: 500,
      status: "partially_refunded",
    });
  });

  test("rejects refunds above the captured payment and a second baseline refund", async () => {
    const system = createSystem();
    const checkout = await system.checkout(standardOrder());

    await expect(
      system.refund({ orderId: checkout.orderId, amountCents: 2_199 }),
    ).rejects.toThrow();

    await system.refund({ orderId: checkout.orderId, amountCents: 500 });
    await expect(
      system.refund({ orderId: checkout.orderId, amountCents: 100 }),
    ).rejects.toThrow();
  });

  test("rejects invalid orders and unknown order refunds", async () => {
    const system = createSystem();

    await expect(
      system.calculateOrder(standardOrder({ items: [] })),
    ).rejects.toThrow();
    await expect(
      system.calculateOrder(
        standardOrder({
          items: [
            {
              productId: "bad",
              name: "Bad item",
              unitPriceCents: 100,
              quantity: 0,
            },
          ],
        }),
      ),
    ).rejects.toThrow();
    await expect(system.refund({ orderId: "not-an-order" })).rejects.toThrow();
  });
}
