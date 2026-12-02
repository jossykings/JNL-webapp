import { NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { cancelOrderAndReleaseStock } from "@/lib/orders/create";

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

  await cancelOrderAndReleaseStock(order.id, "customer");

  return NextResponse.json({ ok: true });
}