import { randomBytes } from "node:crypto";
import { prisma } from "../prisma";

function randomId(prefix: string): string {
  return prefix + randomBytes(12).toString("hex");
}

export async function createSandboxIntent({
  orderId,
  amountCents,
  currency,
}: {
  orderId: string;
  amountCents: number;
  currency: string;
}): Promise<{ id: string; clientSecret: string }> {
  const id = randomId("pi_sbx_");
  const clientSecret = randomId("pi_sbx_secret_");

  await prisma.paymentIntent.create({
    data: {
      id,
      orderId,
      amountCents,
      currency,
      status: "requires_payment_method",
      metadata: { orderId },
      sandbox: true,
      clientSecret,
    },
  });

  await prisma.payment.create({
    data: { orderId, intentId: id, status: "requires_payment_method", amountCents },
  });

  return { id, clientSecret };
}

export type SandboxOutcome = "succeed" | "fail" | "auth" | "cancel";

export async function confirmSandboxIntent(
  intentId: string,
  outcome: SandboxOutcome
): Promise<{ status: string }> {
  const intent = await prisma.paymentIntent.findUnique({ where: { id: intentId } });
  if (!intent) throw new Error("Unknown payment intent");
  if (intent.status === "succeeded") return { status: "succeeded" };
  if (intent.status === "canceled") throw new Error("This payment was cancelled");

  const statusMap: Record<SandboxOutcome, string> = {
    succeed: "succeeded",
    fail: "requires_payment_method",
    auth: "requires_action",
    cancel: "canceled",
  };
  const status = statusMap[outcome];
  const lastError = outcome === "fail" ? "Your card was declined (sandbox test card)." : "";

  await prisma.paymentIntent.update({ where: { id: intentId }, data: { status, lastError } });
  await prisma.payment.updateMany({ where: { intentId }, data: { status, lastError } });

  return { status };
}