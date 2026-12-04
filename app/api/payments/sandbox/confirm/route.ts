import { isSandboxMode } from "@/lib/payments/provider-mode";
import { NextRequest, NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { confirmSandboxIntent } from "@/lib/payments/sandbox";
import { processPaymentEvent } from "@/lib/payments/events";
import { sandboxConfirmSchema } from "@/lib/validations/checkout";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  if (!isSandboxMode()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const body = await request.json().catch(() => null);
  const parsed = sandboxConfirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid confirm request" }, { status: 400 });
  }

  const intent = await prisma.paymentIntent.findFirst({
    where: { id: parsed.data.paymentIntentId, order: { userId: user.id } },
  });
  if (!intent) {
    return NextResponse.json({ error: "Unknown payment intent" }, { status: 404 });
  }

  const result = await confirmSandboxIntent(intent.id, parsed.data.outcome);

  if (intent.orderId) {
    if (result.status === "requires_action") {
      await prisma.order.update({ where: { id: intent.orderId }, data: { requiresAction: true } });
    } else if (result.status === "canceled") {
      const { cancelOrderAndReleaseStock } = await import("@/lib/orders/create");
      await cancelOrderAndReleaseStock(intent.orderId, "customer", { skipProviderCancel: true });
    } else if (result.status === "requires_payment_method") {
      // A sandbox decline never crosses a real network boundary, so there's
      // no webhook to wait for -- route it through the same shared event
      // processor a real payment_intent.payment_failed webhook would use,
      // so the order transition and "Payment failed" notification aren't
      // duplicated logic.
      await processPaymentEvent({
        id: `sbx_${intent.id}_fail_${Date.now()}`,
        type: "payment_intent.payment_failed",
        orderId: intent.orderId,
        intentId: intent.id,
        lastError: "Your card was declined (sandbox test card).",
      });
    }
  }

  return NextResponse.json(result);
}