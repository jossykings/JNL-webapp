import { NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { applyPaymentStatus, applyFulfillmentStatus, canPayment, canFulfillment } from "@/lib/orders/status";
import { releaseStock } from "@/lib/orders/create";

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
  if (["paid", "partially_refunded", "refunded"].includes(order.paymentStatus)) {
    return NextResponse.json(
      { error: "A paid order cannot be cancelled here. Please contact support." },
      { status: 409 }
    );
  }

  if (canPayment(order.paymentStatus, "cancelled")) {
    await applyPaymentStatus(order.id, order.paymentStatus, "cancelled", "customer", "Payment cancelled");
  }
  if (canFulfillment(order.fulfillmentStatus, "cancelled")) {
    await applyFulfillmentStatus(order.id, order.fulfillmentStatus, "cancelled", "customer");
  }
  await releaseStock(order.id);

  return NextResponse.json({ ok: true });
}