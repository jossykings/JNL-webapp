import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { makeOrder } from "../orders/create";
import { listAdminOrders, getAdminOrderDetail, getAdminOrderCsvRows } from "./admin-orders";

describe("admin orders DAL", () => {
  let userId: string;
  let productId: string;
  let orderId: string;
  let invoiceId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Admin Orders Customer",
        email: `admin-orders-dal-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const product = await prisma.product.create({
      data: {
        sku: `ADMIN-ORDERS-DAL-${Date.now()}`,
        name: "Admin Orders DAL Product",
        category: "Test",
        priceCents: 3000,
        stock: 10,
        active: true,
      },
    });
    productId = product.id;

    const order = await makeOrder({
      userId,
      method: "card",
      contact: { name: "Jane", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [
          {
            id: productId,
            name: "Admin Orders DAL Product",
            sku: "ADMIN-ORDERS-DAL",
            unitCents: 3000,
            qty: 1,
            weightKg: 1,
            category: "Test",
          },
        ],
        subtotalCents: 3000,
        shippingCents: 0,
        shippingMethod: "standard",
        shippingLabel: "",
        taxCents: 0,
        taxLabel: "",
        taxRate: 0,
        totalCents: 3000,
        currency: "cad",
      },
      idempotencyKey: `admin-orders-dal-${Date.now()}`,
    });
    orderId = order.id;

    const invoice = await prisma.invoice.create({
      data: {
        number: `JNL-INV-DALTEST-${Date.now()}`,
        orderId,
        orderNumber: order.number,
        subtotalCents: 3000,
        totalCents: 3000,
        snapshot: {},
        file: "dal-test.pdf",
      },
    });
    invoiceId = invoice.id;
    await prisma.order.update({ where: { id: orderId }, data: { invoiceId } });
  });

  afterAll(async () => {
    await prisma.invoice.delete({ where: { id: invoiceId } });
    await prisma.orderEvent.deleteMany({ where: { orderId } });
    await prisma.orderLine.deleteMany({ where: { orderId } });
    await prisma.order.delete({ where: { id: orderId } });
    await prisma.product.delete({ where: { id: productId } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("lists orders matching a free-text search term", async () => {
    const result = await listAdminOrders({ q: "jane@example.com" });
    expect(result.orders.map((o) => o.id)).toContain(orderId);
  });

  it("filters by payment status", async () => {
    const result = await listAdminOrders({ paymentStatus: "requires_payment" });
    expect(result.orders.map((o) => o.id)).toContain(orderId);
    const otherStatus = await listAdminOrders({ paymentStatus: "paid" });
    expect(otherStatus.orders.map((o) => o.id)).not.toContain(orderId);
  });

  it("returns full order detail including the linked invoice", async () => {
    const detail = await getAdminOrderDetail(orderId);
    expect(detail?.lines).toHaveLength(1);
    expect(detail?.invoice?.id).toBe(invoiceId);
  });

  it("returns null detail for an unknown order", async () => {
    const detail = await getAdminOrderDetail("does-not-exist");
    expect(detail).toBeNull();
  });

  it("looks up the real invoice number for the CSV export (the fix)", async () => {
    const rows = await getAdminOrderCsvRows({ q: orderId });
    const row = rows.find((r) => r.id === orderId);
    const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
    expect(row?.invoiceNumber).toBe(invoice?.number);
  });
});