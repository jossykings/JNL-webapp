import { NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { createOrderPaymentIntent } from "@/lib/payments/provider";
import { isSandboxMode } from "@/lib/payments/provider-mode";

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
  if (order.method === "bank") {
    return NextResponse.json({ error: "This order has no payment to retry" }, { status: 409 });
  }
  if (!["requires_payment", "failed", "processing"].includes(order.paymentStatus)) {
    return NextResponse.json({ error: "This order cannot be retried" }, { status: 409 });
  }

  const intent = await createOrderPaymentIntent({
    orderId: order.id,
    amountCents: order.totalCents,
    currency: order.currency,
    userId: user.id,
    description: `Order ${order.number} (retry)`,
    receiptEmail: order.customerEmail,
  });
  await prisma.order.update({ where: { id: order.id }, data: { paymentIntentId: intent.id } });

  return NextResponse.json({
    paymentIntentId: intent.id,
    clientSecret: intent.clientSecret,
    mode: isSandboxMode() ? "sandbox" : "stripe",
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY ?? "",
  });
}