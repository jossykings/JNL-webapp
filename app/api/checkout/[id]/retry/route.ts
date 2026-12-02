import { NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { createSandboxIntent } from "@/lib/payments/sandbox";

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
  if (!["requires_payment", "failed", "processing"].includes(order.paymentStatus)) {
    return NextResponse.json({ error: "This order cannot be retried" }, { status: 409 });
  }

  const intent = await createSandboxIntent({
    orderId: order.id,
    amountCents: order.totalCents,
    currency: order.currency,
  });
  await prisma.order.update({ where: { id: order.id }, data: { paymentIntentId: intent.id } });

  return NextResponse.json({ clientSecret: intent.clientSecret, mode: "sandbox" });
}