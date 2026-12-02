import { NextRequest, NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { confirmSandboxIntent } from "@/lib/payments/sandbox";
import { sandboxConfirmSchema } from "@/lib/validations/checkout";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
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
      const order = await prisma.order.findUnique({ where: { id: intent.orderId } });
      if (order && order.fulfillmentStatus === "unfulfilled") {
        const { applyPaymentStatus, canPayment } = await import("@/lib/orders/status");
        if (canPayment(order.paymentStatus, "cancelled")) {
          await applyPaymentStatus(order.id, order.paymentStatus, "cancelled", "customer", "Payment cancelled");
        }
        const { releaseStock } = await import("@/lib/orders/create");
        await releaseStock(order.id);
      }
    }
  }

  return NextResponse.json(result);
}