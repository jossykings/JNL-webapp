import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { makeOrder, markOrderPaid } from "../orders/create";
import { resolveSalesRange, getSalesData } from "./admin-sales";

describe("resolveSalesRange", () => {
  it("defaults to all-time when no range or dates are given", () => {
    const range = resolveSalesRange({});
    expect(range.key).toBe("all");
    expect(range.from).toBeNull();
  });

  it("resolves a named range to a from/to window", () => {
    const range = resolveSalesRange({ range: "30d" });
    expect(range.key).toBe("30d");
    expect(range.from).not.toBeNull();
    expect(range.to.getTime()).toBeGreaterThan(range.from!.getTime());
  });

  it("resolves a custom from/to pair, swapping if reversed", () => {
    const range = resolveSalesRange({ from: "2026-02-01", to: "2026-01-01" });
    expect(range.key).toBe("custom");
    expect(range.from!.getTime()).toBeLessThan(range.to.getTime());
  });
});

describe("getSalesData", () => {
  let userId: string;
  let productId: string;
  let orderId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Sales DAL Customer",
        email: `sales-dal-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const product = await prisma.product.create({
      data: {
        sku: `SALES-DAL-TEST-${Date.now()}`,
        name: "Sales DAL Test Product",
        category: "Test",
        priceCents: 4000,
        stock: 20,
        active: true,
      },
    });
    productId = product.id;

    const order = await makeOrder({
      userId,
      method: "card",
      contact: { name: "Sales DAL Customer", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [
          {
            id: productId,
            name: "Sales DAL Test Product",
            sku: "SALES-DAL-TEST",
            unitCents: 4000,
            qty: 3,
            weightKg: 1,
            category: "Test",
          },
        ],
        subtotalCents: 12000,
        shippingCents: 1000,
        shippingMethod: "standard",
        shippingLabel: "Standard",
        taxCents: 1300,
        taxLabel: "HST",
        taxRate: 13,
        totalCents: 14300,
        currency: "cad",
      },
      idempotencyKey: `sales-dal-test-${Date.now()}`,
    });
    orderId = order.id;
    await markOrderPaid(orderId);
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { orderId } });
    await prisma.orderEvent.deleteMany({ where: { orderId } });
    await prisma.orderLine.deleteMany({ where: { orderId } });
    await prisma.order.delete({ where: { id: orderId } });
    await prisma.product.delete({ where: { id: productId } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("computes KPIs over all time including the seeded order", async () => {
    const data = await getSalesData({});
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    expect(data.kpis.orders).toBeGreaterThanOrEqual(1);
    expect(data.kpis.revenueCents).toBeGreaterThanOrEqual(order!.totalCents);
    expect(data.kpis.paidCents).toBeGreaterThanOrEqual(order!.totalCents);
    expect(data.kpis.units).toBeGreaterThanOrEqual(3);
  });

  it("breaks down orders by payment status and method", async () => {
    const data = await getSalesData({});
    expect(data.byPaymentStatus.paid).toBeGreaterThanOrEqual(1);
    expect(data.byMethod.card).toBeGreaterThanOrEqual(1);
  });

  it("includes the order in the per-line CSV rows with the invoice-free shape", async () => {
    const data = await getSalesData({});
    const rows = data.csvRows.filter((r) => r.orderId === orderId);
    expect(rows).toHaveLength(1);
    expect(rows[0].product).toBe("Sales DAL Test Product");
    expect(rows[0].qty).toBe(3);
    expect(rows[0].paid).toBe(true);
  });

  it("excludes the order from a range before it was created", async () => {
    const data = await getSalesData({ from: "2020-01-01", to: "2020-01-02" });
    expect(data.csvRows.some((r) => r.orderId === orderId)).toBe(false);
  });
});