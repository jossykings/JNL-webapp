import { describe, expect, it } from "vitest";
import { cartItemsSchema } from "./cart";

describe("cartItemsSchema", () => {
  it("accepts a well-formed items array", () => {
    const result = cartItemsSchema.safeParse({ items: [{ id: "p1", qty: 2 }] });
    expect(result.success).toBe(true);
  });

  it("accepts an empty items array", () => {
    const result = cartItemsSchema.safeParse({ items: [] });
    expect(result.success).toBe(true);
  });

  it("coerces a numeric-string qty", () => {
    const result = cartItemsSchema.safeParse({ items: [{ id: "p1", qty: "3" }] });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items[0].qty).toBe(3);
    }
  });

  it("rejects a missing items field", () => {
    const result = cartItemsSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("rejects a non-array items field", () => {
    const result = cartItemsSchema.safeParse({ items: "not-an-array" });
    expect(result.success).toBe(false);
  });
});