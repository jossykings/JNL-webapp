import { NextResponse } from "next/server";
import type { PaymentStatus } from "@prisma/client";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { PAYMENT_NEXT, addOrderEvent, PAYMENT_LABEL, canFulfillment, applyFulfillmentStatus } from "@/lib/orders/status";
import { releaseStock } from "@/lib/orders/create";

// The exact set of payment statuses PAYMENT_NEXT allows moving to "cancelled"
// from -- used as the atomic concurrency guard below, so this list must stay
// in sync with lib/orders/status.ts's transition table.
const CANCELLABLE_FROM: PaymentStatus[] = (
  Object.keys(PAYMENT_NEXT) as PaymentStatus[]
).filter((status) => PAYMENT_NEXT[status].includes("cancelled"));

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
  if (order.paymentStatus === "cancelled") {
    return NextResponse.json({ ok: true });
  }
  if (!CANCELLABLE_FROM.includes(order.paymentStatus)) {
    return NextResponse.json(
      { error: "This order can no longer be cancelled here. Please contact support." },
      { status: 409 }
    );
  }

  // Atomically claim the cancellation: the `where` only matches the exact
  // legal source statuses, so a concurrent request (or a retry racing this
  // one) can win this update at most once -- only the winner releases stock.
  const claimed = await prisma.order.updateMany({
    where: { id: order.id, paymentStatus: { in: CANCELLABLE_FROM } },
    data: { paymentStatus: "cancelled" },
  });
  if (claimed.count === 0) {
    return NextResponse.json({ ok: true });
  }

  await addOrderEvent(order.id, {
    type: "payment_cancelled",
    label: PAYMENT_LABEL.cancelled,
    actor: "customer",
    note: "Payment cancelled",
  });
  if (canFulfillment(order.fulfillmentStatus, "cancelled")) {
    await applyFulfillmentStatus(order.id, order.fulfillmentStatus, "cancelled", "customer");
  }
  await releaseStock(order.id);

  return NextResponse.json({ ok: true });
}