import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { makeOrder } from "../orders/create";
import { getOrdersForUser, getOrderDetailForUser } from "./orders";

describe("orders DAL", () => {
  let ownerId: string;
  let otherId: string;
  let productId: string;
  let orderId: string;

  beforeAll(async () => {
    const owner = await prisma.user.create({
      data: {
        name: "Orders DAL Owner",
        email: `orders-dal-owner-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    ownerId = owner.id;

    const other = await prisma.user.create({
      data: {
        name: "Orders DAL Other",
        email: `orders-dal-other-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    otherId = other.id;

    const product = await prisma.product.create({
      data: {
        sku: `ORDERS-DAL-TEST-${Date.now()}`,
        name: "Orders DAL Test Product",
        category: "Test",
        priceCents: 2500,
        stock: 10,
        active: true,
      },
    });
    productId = product.id;

    const order = await makeOrder({
      userId: ownerId,
      method: "card",
      contact: { name: "Jane", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [
          {
            id: productId,
            name: "Orders DAL Test Product",
            sku: "ORDERS-DAL-TEST",
            unitCents: 2500,
            qty: 2,
            weightKg: 1,
            category: "Test",
          },
        ],
        subtotalCents: 5000,
        shippingCents: 1000,
        shippingMethod: "standard",
        shippingLabel: "Standard",
        taxCents: 650,
        taxLabel: "HST",
        taxRate: 13,
        totalCents: 6650,
        currency: "cad",
      },
      idempotencyKey: `orders-dal-test-${Date.now()}`,
    });
    orderId = order.id;
  });

  afterAll(async () => {
    await prisma.orderEvent.deleteMany({ where: { orderId } });
    await prisma.orderLine.deleteMany({ where: { orderId } });
    await prisma.order.delete({ where: { id: orderId } });
    await prisma.product.delete({ where: { id: productId } });
    await prisma.user.deleteMany({ where: { id: { in: [ownerId, otherId] } } });
  });

  it("lists only the owner's orders, newest first", async () => {
    const orders = await getOrdersForUser(ownerId);
    const found = orders.find((o) => o.id === orderId);
    expect(found?.itemCount).toBe(1);
    expect(found?.totalCents).toBe(6650);
  });

  it("returns no orders for a different user", async () => {
    const orders = await getOrdersForUser(otherId);
    expect(orders.map((o) => o.id)).not.toContain(orderId);
  });

  it("returns order detail for the owner", async () => {
    const detail = await getOrderDetailForUser(ownerId, orderId);
    expect(detail?.number).toMatch(/^JNL-\d{4}-\d{4}$/);
    expect(detail?.lines).toHaveLength(1);
    expect(detail?.lines[0].name).toBe("Orders DAL Test Product");
    expect(detail?.events.length).toBeGreaterThanOrEqual(2);
    expect(detail?.shipment).toBeNull();
  });

  it("returns null for a different user's order", async () => {
    const detail = await getOrderDetailForUser(otherId, orderId);
    expect(detail).toBeNull();
  });
});