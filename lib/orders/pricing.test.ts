import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { priceLines, quote } from "./pricing";

describe("order pricing", () => {
  let activeProductId: string;
  let lowStockProductId: string;

  beforeAll(async () => {
    const active = await prisma.product.create({
      data: {
        sku: `PRICING-TEST-${Date.now()}`,
        name: "Pricing Test Product",
        category: "Test",
        priceCents: 2500,
        stock: 10,
        weightKg: 2,
        active: true,
      },
    });
    activeProductId = active.id;

    const lowStock = await prisma.product.create({
      data: {
        sku: `PRICING-LOWSTOCK-${Date.now()}`,
        name: "Low Stock Product",
        category: "Test",
        priceCents: 1000,
        stock: 1,
        active: true,
      },
    });
    lowStockProductId = lowStock.id;
  });

  afterAll(async () => {
    await prisma.product.deleteMany({ where: { id: { in: [activeProductId, lowStockProductId] } } });
  });

  it("prices a valid line from the live product record, not the client", async () => {
    const { lines, errors } = await priceLines([{ id: activeProductId, qty: 2 }]);
    expect(errors).toEqual([]);
    expect(lines).toEqual([
      {
        id: activeProductId,
        name: "Pricing Test Product",
        sku: expect.any(String),
        unitCents: 2500,
        qty: 2,
        weightKg: 2,
        category: "Test",
      },
    ]);
  });

  it("flags a quantity exceeding stock but still returns the line", async () => {
    const { lines, errors } = await priceLines([{ id: lowStockProductId, qty: 5 }]);
    expect(errors.length).toBe(1);
    expect(lines.length).toBe(1);
  });

  it("returns an empty-cart error for no items", async () => {
    const { lines, errors } = await priceLines([]);
    expect(lines).toEqual([]);
    expect(errors).toEqual(["Your cart is empty."]);
  });

  const config = {
    shipping: {
      freeOverCents: 999999999,
      perKgCents: 0,
      maxWeightKg: 500,
      zones: [{ id: "on", label: "Ontario", prefixes: ["M"], cents: 1000 }],
      methods: [{ id: "standard", label: "Standard", days: "3-5 days", multiplier: 1 }],
    },
    taxRates: { ON: { label: "HST", rate: 13 } },
    onShippingTax: true,
    currency: "cad",
  };

  it("returns an address-not-ready quote with no shipping/tax when no destination is given", async () => {
    const result = await quote(
      { items: [{ id: activeProductId, qty: 1 }], postalCode: "", province: "", method: "standard" },
      config
    );
    expect(result.addressReady).toBe(false);
    expect(result.shippingCents).toBe(0);
    expect(result.taxCents).toBe(0);
  });

  it("computes a full quote once a valid destination is given", async () => {
    const result = await quote(
      {
        items: [{ id: activeProductId, qty: 1 }],
        postalCode: "M5V 3L9",
        province: "ON",
        method: "standard",
      },
      config
    );
    expect(result.ok).toBe(true);
    expect(result.subtotalCents).toBe(2500);
    expect(result.shippingCents).toBe(1000);
    // taxable = 2500 + 1000 = 3500, 13% = 455
    expect(result.taxCents).toBe(455);
    expect(result.totalCents).toBe(2500 + 1000 + 455);
  });
});