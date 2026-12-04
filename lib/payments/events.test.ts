import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { makeOrder } from "../orders/create";
import { processPaymentEvent } from "./events";

describe("processPaymentEvent", () => {
  let userId: string;
  let productId: string;
  let orderId: string;
  let eventCounter = 0;
  let orderNumber: string;

  function nextEventId(): string {
    eventCounter += 1;
    return `evt_test_${Date.now()}_${eventCounter}`;
  }

  beforeEach(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Events Test User",
        email: `events-test-${Date.now()}-${Math.random()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const product = await prisma.product.create({
      data: {
        sku: `EVENTS-TEST-${Date.now()}-${Math.random()}`,
        name: "Events Test Product",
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
            name: "Events Test Product",
            sku: "EVENTS-TEST",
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
      idempotencyKey: `events-test-${Date.now()}-${Math.random()}`,
    });
    orderId = order.id;
    orderNumber = order.number;
  });

  afterEach(async () => {
    await prisma.notification.deleteMany({ where: { orderId } });
    await prisma.webhookEvent.deleteMany({ where: { id: { startsWith: "evt_test_" } } });
    await prisma.orderEvent.deleteMany({ where: { orderId } });
    await prisma.orderLine.deleteMany({ where: { orderId } });
    await prisma.order.delete({ where: { id: orderId } });
    await prisma.product.delete({ where: { id: productId } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("creates a 'Payment failed' notification on a payment_intent.payment_failed event", async () => {
    await processPaymentEvent({
      id: nextEventId(),
      type: "payment_intent.payment_failed",
      orderId,
      intentId: "pi_test_1",
      lastError: "Your card was declined.",
    });

    const notification = await prisma.notification.findFirst({ where: { orderId } });
    expect(notification?.title).toBe("Payment failed");
    expect(notification?.body).toBe(
      `We could not process the payment for order ${orderNumber}. You can try again with another card.`
    );
  });

  it("marks the order paid on a succeeded event", async () => {
    const result = await processPaymentEvent({
      id: nextEventId(),
      type: "payment_intent.succeeded",
      orderId,
      intentId: "pi_test_1",
    });
    expect(result).toEqual({ duplicate: false, outcome: "order_paid" });

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    expect(order?.paymentStatus).toBe("paid");
  });

  it("is a no-op the second time the same event id is processed", async () => {
    const eventId = nextEventId();
    await processPaymentEvent({ id: eventId, type: "payment_intent.succeeded", orderId, intentId: "pi_test_1" });
    const second = await processPaymentEvent({
      id: eventId,
      type: "payment_intent.succeeded",
      orderId,
      intentId: "pi_test_1",
    });
    expect(second.duplicate).toBe(true);
  });

  it("records a reconcile note instead of corrupting state for a late success on a cancelled order", async () => {
    await processPaymentEvent({ id: nextEventId(), type: "payment_intent.canceled", orderId, intentId: "pi_test_1" });

    const result = await processPaymentEvent({
      id: nextEventId(),
      type: "payment_intent.succeeded",
      orderId,
      intentId: "pi_test_1",
    });
    expect(result.outcome).toBe("late_success_reconcile");

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    expect(order?.paymentStatus).toBe("cancelled");

    const audit = await prisma.auditLog.findFirst({ where: { action: "payment.late_success", targetId: orderId } });
    expect(audit).not.toBeNull();
  });

  it("sets lastPaymentError and moves to failed on a payment_failed event", async () => {
    const result = await processPaymentEvent({
      id: nextEventId(),
      type: "payment_intent.payment_failed",
      orderId,
      intentId: "pi_test_1",
      lastError: "Your card was declined.",
    });
    expect(result.outcome).toBe("payment_failed");

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    expect(order?.paymentStatus).toBe("failed");
    expect(order?.lastPaymentError).toBe("Your card was declined.");
  });

  it("sets requiresAction on a requires_action event", async () => {
    const result = await processPaymentEvent({
      id: nextEventId(),
      type: "payment_intent.requires_action",
      orderId,
      intentId: "pi_test_1",
    });
    expect(result.outcome).toBe("requires_action");

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    expect(order?.requiresAction).toBe(true);
  });

  it("cancels the order and releases stock on a canceled event", async () => {
    const before = await prisma.product.findUnique({ where: { id: productId } });
    const result = await processPaymentEvent({
      id: nextEventId(),
      type: "payment_intent.canceled",
      orderId,
      intentId: "pi_test_1",
    });
    expect(result.outcome).toBe("cancelled");

    const after = await prisma.product.findUnique({ where: { id: productId } });
    expect(after!.stock).toBe(before!.stock + 1);
  });
});