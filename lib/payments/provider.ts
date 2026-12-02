import { prisma } from "../prisma";
import { isSandboxMode } from "./provider-mode";
import { createSandboxIntent } from "./sandbox";
import {
  getOrCreateStripeCustomer,
  createStripePaymentIntent,
  retrieveStripePaymentIntent,
  cancelStripePaymentIntent,
} from "./stripe-provider";

export async function createOrderPaymentIntent({
  orderId,
  amountCents,
  currency,
  userId,
  description,
  receiptEmail,
}: {
  orderId: string;
  amountCents: number;
  currency: string;
  userId: string;
  description: string;
  receiptEmail: string;
}): Promise<{ id: string; clientSecret: string }> {
  if (isSandboxMode()) {
    return createSandboxIntent({ orderId, amountCents, currency });
  }
  const customerId = await getOrCreateStripeCustomer(userId);
  const intent = await createStripePaymentIntent({
    orderId,
    amountCents,
    currency,
    customerId,
    description,
    receiptEmail,
  });
  return { id: intent.id, clientSecret: intent.clientSecret };
}

export async function retrieveOrderPaymentIntent(
  intentId: string
): Promise<{ status: string; lastError: string }> {
  const local = await prisma.paymentIntent.findUnique({ where: { id: intentId } });
  if (!local) throw new Error("Unknown payment intent");
  if (local.sandbox) {
    return { status: local.status, lastError: local.lastError };
  }
  const live = await retrieveStripePaymentIntent(intentId);
  await prisma.paymentIntent.update({
    where: { id: intentId },
    data: { status: live.status, lastError: live.lastError },
  });
  return live;
}

export async function cancelOrderPaymentIntent(intentId: string): Promise<void> {
  const local = await prisma.paymentIntent.findUnique({ where: { id: intentId } });
  if (!local || local.sandbox) return;
  try {
    await cancelStripePaymentIntent(intentId);
  } catch {
    // Best-effort -- if the live cancel call fails (e.g. already succeeded
    // on Stripe's side moments before this ran), the webhook or a later
    // sync call settles the local record either way.
  }
}