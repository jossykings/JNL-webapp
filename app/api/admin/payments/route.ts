import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { isSandboxMode } from "@/lib/payments/provider-mode";

export async function GET(request: NextRequest) {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const orders = await prisma.order.findMany({
    where: {
      OR: [
        { paymentIntentId: { not: "" } },
        { paymentStatus: { in: ["failed", "requires_payment", "processing"] } },
      ],
    },
    include: { lines: true },
    orderBy: { createdAt: "desc" },
  });

  const statusFilter = request.nextUrl.searchParams.get("status");
  const rows = orders
    .filter((o) => !statusFilter || o.paymentStatus === statusFilter)
    .map((o) => ({
      orderId: o.id,
      orderNumber: o.number,
      createdAt: o.createdAt,
      customerName: o.customerName,
      amountCents: o.totalCents,
      currency: o.currency,
      paymentStatus: o.paymentStatus,
      itemSummary: o.lines.map((l) => `${l.qty}× ${l.name}`).join(", ").slice(0, 180),
      intentId: o.paymentIntentId,
      lastError: o.lastPaymentError,
      refundedCents: o.refundedCents,
      requiresAction: o.requiresAction,
    }));

  return NextResponse.json({ payments: rows, mode: isSandboxMode() ? "sandbox" : "stripe" });
}