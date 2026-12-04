import { NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { buildReceiptPdf, receiptFilename } from "@/lib/invoices";
import { logAudit } from "@/lib/audit";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ orderId: string }> }
) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { orderId } = await params;
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }
  if (!["paid", "partially_refunded", "refunded"].includes(order.paymentStatus)) {
    return NextResponse.json(
      { error: "A receipt exists only after a payment has been received" },
      { status: 409 }
    );
  }

  const intent = order.paymentIntentId
    ? await prisma.paymentIntent.findUnique({ where: { id: order.paymentIntentId } })
    : null;

  const pdf = await buildReceiptPdf({
    number: order.number,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    totalCents: order.totalCents,
    currency: order.currency,
    paymentStatus: order.paymentStatus,
    method: order.method,
    sandbox: intent?.sandbox ?? true,
  });

  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "receipt.downloaded",
    target: "order",
    targetId: order.id,
  });

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${receiptFilename(order.number)}.pdf"`,
    },
  });
}