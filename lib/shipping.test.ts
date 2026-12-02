import { describe, expect, it } from "vitest";
import { normalizePostal, validPostal, checkDestination, shippingOptions } from "./shipping";

describe("normalizePostal / validPostal", () => {
  it("normalizes a lowercase, unspaced postal code", () => {
    expect(normalizePostal("m5v3l9")).toBe("M5V 3L9");
  });

  it("rejects a postal code starting with a disallowed letter", () => {
    expect(validPostal("D5V 3L9")).toBe(false);
  });

  it("accepts a valid postal code", () => {
    expect(validPostal("M5V 3L9")).toBe(true);
  });
});

describe("checkDestination", () => {
  it("rejects an empty postal code", () => {
    const result = checkDestination({ postalCode: "", province: "ON" });
    expect(result.ok).toBe(false);
  });

  it("rejects a province mismatch and suggests the correct one", () => {
    const result = checkDestination({ postalCode: "M5V 3L9", province: "BC" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.province).toBe("ON");
    }
  });

  it("accepts a matching postal code and province", () => {
    const result = checkDestination({ postalCode: "M5V 3L9", province: "ON" });
    expect(result).toEqual({ ok: true, postalCode: "M5V 3L9", province: "ON" });
  });
});

describe("shippingOptions", () => {
  const config = {
    freeOverCents: 50000,
    perKgCents: 100,
    maxWeightKg: 500,
    zones: [{ id: "on-qc", label: "Ontario & Quebec", prefixes: ["M"], cents: 1500 }],
    methods: [
      { id: "standard", label: "Standard", days: "3-5 days", multiplier: 1 },
      { id: "express", label: "Express", days: "1-2 days", multiplier: 2 },
    ],
  };

  it("returns an unserviceable error for an unmatched zone", () => {
    const result = shippingOptions({
      subtotalCents: 1000,
      weightKg: 1,
      postalCode: "V5K 0A1",
      province: "BC",
      config,
    });
    expect(result.ok).toBe(false);
  });

  it("computes zone base rate with no extra weight surcharge under 1kg", () => {
    const result = shippingOptions({
      subtotalCents: 1000,
      weightKg: 1,
      postalCode: "M5V 3L9",
      province: "ON",
      config,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.options.find((o) => o.id === "standard")?.cents).toBe(1500);
      expect(result.options.find((o) => o.id === "express")?.cents).toBe(3000);
    }
  });

  it("adds a per-kg surcharge for weight over 1kg, rounded up", () => {
    const result = shippingOptions({
      subtotalCents: 1000,
      weightKg: 2.5,
      postalCode: "M5V 3L9",
      province: "ON",
      config,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      // extraKg = ceil(2.5 - 1) = 2, surcharge = 200, base = 1500 + 200 = 1700
      expect(result.options.find((o) => o.id === "standard")?.cents).toBe(1700);
    }
  });

  it("makes every method free once the subtotal threshold is met", () => {
    const result = shippingOptions({
      subtotalCents: 50000,
      weightKg: 1,
      postalCode: "M5V 3L9",
      province: "ON",
      config,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.free).toBe(true);
      expect(result.options.every((o) => o.cents === 0)).toBe(true);
    }
  });

  it("rejects weight above the configured maximum", () => {
    const result = shippingOptions({
      subtotalCents: 1000,
      weightKg: 600,
      postalCode: "M5V 3L9",
      province: "ON",
      config,
    });
    expect(result.ok).toBe(false);
  });
});