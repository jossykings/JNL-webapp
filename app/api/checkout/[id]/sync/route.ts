import { NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { markOrderPaid } from "@/lib/orders/create";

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

  const intent = order.paymentIntentId
    ? await prisma.paymentIntent.findUnique({ where: { id: order.paymentIntentId } })
    : null;

  if (intent?.status === "succeeded") {
    await markOrderPaid(order.id, "sync");
  }

  const updated = await prisma.order.findUnique({ where: { id } });
  return NextResponse.json({ order: { id: updated?.id, paymentStatus: updated?.paymentStatus } });
}