import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { makeOrder, findOrderByIdempotencyKey, markOrderPaid, cancelOrderAndReleaseStock } from "./create";
import type { PricedLine } from "./pricing";

describe("cancelOrderAndReleaseStock", () => {
  let userId: string;
  let productId: string;
  let orderId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Cancel Test User",
        email: `cancel-shared-test-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const product = await prisma.product.create({
      data: {
        sku: `CANCEL-SHARED-TEST-${Date.now()}`,
        name: "Cancel Shared Test Product",
        category: "Test",
        priceCents: 2000,
        stock: 5,
        active: true,
      },
    });
    productId = product.id;

    const order = await makeOrder({
      userId,
      contact: { name: "Jane", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [
          {
            id: productId,
            name: "Cancel Shared Test Product",
            sku: "CANCEL-SHARED-TEST",
            unitCents: 2000,
            qty: 2,
            weightKg: 1,
            category: "Test",
          },
        ],
        subtotalCents: 4000,
        shippingCents: 0,
        shippingMethod: "standard",
        shippingLabel: "",
        taxCents: 0,
        taxLabel: "",
        taxRate: 0,
        totalCents: 4000,
        currency: "cad",
      },
      idempotencyKey: `cancel-shared-test-${Date.now()}`,
      method: "card",
    });
    orderId = order.id;
  });

  afterAll(async () => {
    await prisma.orderEvent.deleteMany({ where: { orderId } });
    await prisma.orderLine.deleteMany({ where: { orderId } });
    await prisma.order.delete({ where: { id: orderId } });
    await prisma.product.delete({ where: { id: productId } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("cancels the order and releases stock exactly once", async () => {
    const before = await prisma.product.findUnique({ where: { id: productId } });
    const result = await cancelOrderAndReleaseStock(orderId, "customer", { skipProviderCancel: true });
    expect(result).toBe(true);

    const after = await prisma.product.findUnique({ where: { id: productId } });
    expect(after!.stock).toBe(before!.stock + 2);

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    expect(order?.paymentStatus).toBe("cancelled");
  });

  it("is a no-op on a second call -- stock is not released twice", async () => {
    const before = await prisma.product.findUnique({ where: { id: productId } });
    const result = await cancelOrderAndReleaseStock(orderId, "customer", { skipProviderCancel: true });
    expect(result).toBe(false);

    const after = await prisma.product.findUnique({ where: { id: productId } });
    expect(after!.stock).toBe(before!.stock);
  });
});


describe("makeOrder", () => {
  let userId: string;
  let productId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Order Test User",
        email: `order-create-test-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const product = await prisma.product.create({
      data: {
        sku: `ORDER-CREATE-TEST-${Date.now()}`,
        name: "Order Create Test Product",
        category: "Test",
        priceCents: 5000,
        stock: 3,
        active: true,
      },
    });
    productId = product.id;
  });

  afterAll(async () => {
    await prisma.orderEvent.deleteMany({ where: { order: { userId } } });
    await prisma.orderLine.deleteMany({ where: { order: { userId } } });
    await prisma.order.deleteMany({ where: { userId } });
    await prisma.product.delete({ where: { id: productId } });
    await prisma.user.delete({ where: { id: userId } });
  });

  const makeLine = (qty: number): PricedLine => ({
    id: productId,
    name: "Order Create Test Product",
    sku: "ORDER-CREATE-TEST",
    unitCents: 5000,
    qty,
    weightKg: 1,
    category: "Test",
  });

  it("creates an order, snapshots prices, and reserves stock", async () => {
    const order = await makeOrder({
      userId,
      method: "card",
      contact: { name: "Jane", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [makeLine(2)],
        subtotalCents: 10000,
        shippingCents: 1500,
        shippingMethod: "standard",
        shippingLabel: "Standard",
        taxCents: 1495,
        taxLabel: "HST",
        taxRate: 13,
        totalCents: 12995,
        currency: "cad",
      },
      idempotencyKey: `test-key-${Date.now()}`,
    });

    expect(order.totalCents).toBe(12995);
    expect(order.paymentStatus).toBe("requires_payment");
    expect(order.number).toMatch(/^JNL-\d{4}-\d{4}$/);

    const product = await prisma.product.findUnique({ where: { id: productId } });
    expect(product?.stock).toBe(1); // 3 - 2

    const events = await prisma.orderEvent.findMany({ where: { orderId: order.id } });
    expect(events.map((e) => e.type).sort()).toEqual(["created", "payment_pending"]);
  });

  it("rejects an order that would oversell remaining stock", async () => {
    await expect(
      makeOrder({
        userId,
        method: "card",
        contact: { name: "Jane", email: "jane@example.com", phone: "+1 416 555 0134" },
        address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
        quote: {
          lines: [makeLine(5)], // only 1 left in stock after the previous test
          subtotalCents: 25000,
          shippingCents: 0,
          shippingMethod: "standard",
          shippingLabel: "Standard",
          taxCents: 0,
          taxLabel: "",
          taxRate: 0,
          totalCents: 25000,
          currency: "cad",
        },
        idempotencyKey: `test-key-oversell-${Date.now()}`,
      })
    ).rejects.toThrow();

    const product = await prisma.product.findUnique({ where: { id: productId } });
    expect(product?.stock).toBe(1); // unchanged -- the failed attempt didn't partially decrement
  });

  it("finds an existing order by idempotency key without creating a duplicate", async () => {
    const key = `test-key-replay-${Date.now()}`;
    const first = await makeOrder({
      userId,
      method: "card",
      contact: { name: "Jane", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [makeLine(1)],
        subtotalCents: 5000,
        shippingCents: 0,
        shippingMethod: "standard",
        shippingLabel: "Standard",
        taxCents: 0,
        taxLabel: "",
        taxRate: 0,
        totalCents: 5000,
        currency: "cad",
      },
      idempotencyKey: key,
    });

    const found = await findOrderByIdempotencyKey(userId, key);
    expect(found?.id).toBe(first.id);
  });

  it("marks an order paid only when the transition is legal", async () => {
    const order = await makeOrder({
      userId,
      method: "card",
      contact: { name: "Jane", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [],
        subtotalCents: 0,
        shippingCents: 0,
        shippingMethod: "standard",
        shippingLabel: "",
        taxCents: 0,
        taxLabel: "",
        taxRate: 0,
        totalCents: 0,
        currency: "cad",
      },
      idempotencyKey: `test-key-markpaid-${Date.now()}`,
    });

    const paidNow = await markOrderPaid(order.id);
    expect(paidNow).toBe(true);

    const paidAgain = await markOrderPaid(order.id);
    expect(paidAgain).toBe(false); // already paid, no-op
  });

  it("creates a 'Payment received' notification when marking an order paid", async () => {
    const order = await makeOrder({
      userId,
      method: "card",
      contact: { name: "Jane", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [],
        subtotalCents: 0,
        shippingCents: 0,
        shippingMethod: "standard",
        shippingLabel: "",
        taxCents: 0,
        taxLabel: "",
        taxRate: 0,
        totalCents: 0,
        currency: "cad",
      },
      idempotencyKey: `test-key-notif-${Date.now()}`,
    });

    await markOrderPaid(order.id);

    const notification = await prisma.notification.findFirst({ where: { orderId: order.id } });
    expect(notification?.title).toBe("Payment received");
    expect(notification?.body).toBe(`We received your payment for order ${order.number}.`);

    await prisma.notification.deleteMany({ where: { orderId: order.id } });
  });
});