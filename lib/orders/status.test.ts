import { describe, expect, it } from "vitest";
import { canPayment, canFulfillment, PAYMENT_NEXT, FULFILLMENT_NEXT } from "./status";

describe("canPayment", () => {
  it("allows a no-op transition", () => {
    expect(canPayment("paid", "paid")).toBe(true);
  });

  it("allows a legal transition", () => {
    expect(canPayment("requires_payment", "paid")).toBe(true);
  });

  it("rejects an illegal transition", () => {
    expect(canPayment("cancelled", "paid")).toBe(false);
  });

  it("rejects moving backward from a terminal state", () => {
    expect(canPayment("refunded", "paid")).toBe(false);
  });
});

describe("canFulfillment", () => {
  it("allows a no-op transition", () => {
    expect(canFulfillment("shipped", "shipped")).toBe(true);
  });

  it("allows shipped back to out_for_delivery and vice versa", () => {
    expect(canFulfillment("shipped", "out_for_delivery")).toBe(true);
    expect(canFulfillment("out_for_delivery", "shipped")).toBe(true);
  });

  it("rejects a terminal-state transition", () => {
    expect(canFulfillment("delivered", "shipped")).toBe(false);
  });
});

describe("transition tables are exhaustive over every status", () => {
  it("PAYMENT_NEXT has an entry for every PaymentStatus value", () => {
    const statuses = [
      "requires_payment", "processing", "paid", "failed",
      "cancelled", "refund_pending", "partially_refunded", "refunded",
    ] as const;
    for (const status of statuses) {
      expect(PAYMENT_NEXT[status]).toBeDefined();
    }
  });

  it("FULFILLMENT_NEXT has an entry for every FulfillmentStatus value", () => {
    const statuses = [
      "unfulfilled", "processing", "shipped", "out_for_delivery", "delivered", "cancelled",
    ] as const;
    for (const status of statuses) {
      expect(FULFILLMENT_NEXT[status]).toBeDefined();
    }
  });
});