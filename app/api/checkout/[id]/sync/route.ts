import { NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { markOrderPaid } from "@/lib/orders/create";
import { applyPaymentStatus, canPayment } from "@/lib/orders/status";
import { retrieveOrderPaymentIntent } from "@/lib/payments/provider";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const order = await prisma.order.findFirst({ where: { id, userId: user.id } });
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (order.paymentIntentId) {
    try {
      const live = await retrieveOrderPaymentIntent(order.paymentIntentId);
      if (live.status === "succeeded") {
        await markOrderPaid(order.id, "sync");
      } else if (live.status === "processing" && canPayment(order.paymentStatus, "processing")) {
        await applyPaymentStatus(
          order.id,
          order.paymentStatus,
          "processing",
          "sync",
          "Provider is processing the payment"
        );
      } else if (live.lastError && order.paymentStatus === "failed") {
        await prisma.order.update({ where: { id: order.id }, data: { lastPaymentError: live.lastError } });
      }
    } catch {
      // Provider hiccup -- the webhook (or a later sync call) will settle it.
    }
  }

  const updated = await prisma.order.findUnique({ where: { id } });
  return NextResponse.json({ order: { id: updated?.id, paymentStatus: updated?.paymentStatus } });
}