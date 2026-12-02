import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { createSandboxIntent, confirmSandboxIntent } from "./sandbox";

describe("sandbox payment provider", () => {
  let userId: string;
  let orderId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Sandbox Test User",
        email: `sandbox-test-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const order = await prisma.order.create({
      data: {
        number: `JNL-TEST-${Date.now()}`,
        userId,
        customerName: "Jane",
        customerEmail: "jane@example.com",
        shippingAddress: {},
        subtotalCents: 1000,
        shippingCents: 0,
        taxCents: 0,
        taxLines: [],
        totalCents: 1000,
        idempotencyKey: `sandbox-test-${Date.now()}`,
      },
    });
    orderId = order.id;
  });

  afterAll(async () => {
    await prisma.payment.deleteMany({ where: { orderId } });
    await prisma.paymentIntent.deleteMany({ where: { orderId } });
    await prisma.order.delete({ where: { id: orderId } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("creates an intent with a client secret and a matching payment ledger row", async () => {
    const intent = await createSandboxIntent({ orderId, amountCents: 1000, currency: "cad" });
    expect(intent.id).toMatch(/^pi_sbx_/);
    expect(intent.clientSecret).toMatch(/^pi_sbx_secret_/);

    const payment = await prisma.payment.findFirst({ where: { orderId, intentId: intent.id } });
    expect(payment?.status).toBe("requires_payment_method");
  });

  it("confirms with outcome 'succeed' and sets status to succeeded", async () => {
    const intent = await createSandboxIntent({ orderId, amountCents: 1000, currency: "cad" });
    const result = await confirmSandboxIntent(intent.id, "succeed");
    expect(result.status).toBe("succeeded");
  });

  it("confirms with outcome 'fail' and records a last error", async () => {
    const intent = await createSandboxIntent({ orderId, amountCents: 1000, currency: "cad" });
    const result = await confirmSandboxIntent(intent.id, "fail");
    expect(result.status).toBe("requires_payment_method");
    const updated = await prisma.paymentIntent.findUnique({ where: { id: intent.id } });
    expect(updated?.lastError).toContain("declined");
  });

  it("confirms with outcome 'auth' and sets requires_action", async () => {
    const intent = await createSandboxIntent({ orderId, amountCents: 1000, currency: "cad" });
    const result = await confirmSandboxIntent(intent.id, "auth");
    expect(result.status).toBe("requires_action");
  });

  it("rejects confirming an already-cancelled intent", async () => {
    const intent = await createSandboxIntent({ orderId, amountCents: 1000, currency: "cad" });
    await confirmSandboxIntent(intent.id, "cancel");
    await expect(confirmSandboxIntent(intent.id, "succeed")).rejects.toThrow();
  });

  it("is idempotent once already succeeded", async () => {
    const intent = await createSandboxIntent({ orderId, amountCents: 1000, currency: "cad" });
    await confirmSandboxIntent(intent.id, "succeed");
    const result = await confirmSandboxIntent(intent.id, "succeed");
    expect(result.status).toBe("succeeded");
  });
});