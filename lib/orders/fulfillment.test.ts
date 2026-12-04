import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { makeOrder } from "./create";
import { updateFulfillment, addTrackingEvent } from "./fulfillment";

describe("updateFulfillment", () => {
  let userId: string;
  let productId: string;
  let orderId: string;

  beforeEach(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Fulfillment Test User",
        email: `fulfillment-test-${Date.now()}-${Math.random()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const product = await prisma.product.create({
      data: {
        sku: `FULFILLMENT-TEST-${Date.now()}-${Math.random()}`,
        name: "Fulfillment Test Product",
        category: "Test",
        priceCents: 2000,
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
            name: "Fulfillment Test Product",
            sku: "FULFILLMENT-TEST",
            unitCents: 2000,
            qty: 1,
            weightKg: 1,
            category: "Test",
          },
        ],
        subtotalCents: 2000,
        shippingCents: 0,
        shippingMethod: "standard",
        shippingLabel: "3-5 business days",
        taxCents: 0,
        taxLabel: "",
        taxRate: 0,
        totalCents: 2000,
        currency: "cad",
      },
      idempotencyKey: `fulfillment-test-${Date.now()}-${Math.random()}`,
    });
    orderId = order.id;
  });

  afterEach(async () => {
    await prisma.trackingEvent.deleteMany({ where: { shipment: { orderId } } });
    await prisma.shipment.deleteMany({ where: { orderId } });
    await prisma.orderEvent.deleteMany({ where: { orderId } });
    await prisma.orderLine.deleteMany({ where: { orderId } });
    await prisma.order.delete({ where: { id: orderId } });
    await prisma.product.delete({ where: { id: productId } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("rejects marking shipped with no tracking number and none on file", async () => {
    const result = await updateFulfillment(orderId, { to: "shipped", actor: "admin" });
    expect(result.ok).toBe(false);
  });

  it("marks processing with no tracking number required", async () => {
    const result = await updateFulfillment(orderId, { to: "processing", actor: "admin" });
    expect(result.ok).toBe(true);
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    expect(order?.fulfillmentStatus).toBe("processing");
  });

  it("marks shipped with a tracking number, creates a shipment, and estimates delivery", async () => {
    const result = await updateFulfillment(orderId, {
      to: "shipped",
      actor: "admin",
      carrier: "Canada Post",
      trackingNumber: "CP123456789CA",
      trackingUrl: "https://www.canadapost.ca/track/CP123456789CA",
    });
    expect(result.ok).toBe(true);

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    expect(order?.fulfillmentStatus).toBe("shipped");
    expect(order?.estimateDeliveryAt).not.toBe("");

    const shipment = await prisma.shipment.findUnique({
      where: { orderId },
      include: { trackingEvents: true },
    });
    expect(shipment?.trackingNumber).toBe("CP123456789CA");
    expect(shipment?.trackingEvents.length).toBeGreaterThanOrEqual(1);
  });

  it("rejects a tracking URL that doesn't start with http(s)://", async () => {
    const result = await updateFulfillment(orderId, {
      to: "shipped",
      actor: "admin",
      trackingNumber: "CP123",
      trackingUrl: "ftp://example.com",
    });
    expect(result.ok).toBe(false);
  });

  it("rejects an illegal fulfillment transition", async () => {
    const result = await updateFulfillment(orderId, { to: "delivered", actor: "admin" });
    expect(result.ok).toBe(false);
  });

  it("requires an existing shipment before adding a manual tracking event", async () => {
    const result = await addTrackingEvent(orderId, { status: "in_transit", description: "On the way" });
    expect(result.ok).toBe(false);
  });

  it("appends a manual tracking event once a shipment exists", async () => {
    await updateFulfillment(orderId, {
      to: "shipped",
      actor: "admin",
      trackingNumber: "CP999",
    });
    const result = await addTrackingEvent(orderId, {
      status: "in_transit",
      description: "Arrived at sorting facility",
      location: "Toronto, ON",
    });
    expect(result.ok).toBe(true);

    const shipment = await prisma.shipment.findUnique({
      where: { orderId },
      include: { trackingEvents: true },
    });
    expect(shipment?.trackingEvents.some((e) => e.label === "Arrived at sorting facility")).toBe(true);
  });
});