import { NextRequest, NextResponse } from "next/server";
import type { PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { getAdminOrderCsvRows } from "@/lib/dal/admin-orders";
import { logAudit } from "@/lib/audit";

function cell(value: unknown): string {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

export async function GET(request: NextRequest) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const params = request.nextUrl.searchParams;
  const rows = await getAdminOrderCsvRows({
    q: params.get("q") ?? undefined,
    paymentStatus: (params.get("paymentStatus") as PaymentStatus) ?? undefined,
    fulfillmentStatus: (params.get("fulfillmentStatus") as FulfillmentStatus) ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
  });

  const head = [
    "Order number",
    "Date",
    "Customer",
    "Email",
    "Phone",
    "Payment status",
    "Fulfillment status",
    "Subtotal",
    "Discount",
    "Shipping",
    "Tax",
    "Total",
    "Currency",
    "Refunded",
    "Payment intent",
    "Invoice",
  ];
  const lines = [
    head,
    ...rows.map((r) => [
      r.number,
      r.createdAt.toISOString().slice(0, 10),
      r.customerName,
      r.customerEmail,
      r.customerPhone,
      r.paymentStatus,
      r.fulfillmentStatus,
      dollars(r.subtotalCents),
      dollars(r.discountCents),
      dollars(r.shippingCents),
      dollars(r.taxCents),
      dollars(r.totalCents),
      r.currency.toUpperCase(),
      dollars(r.refundedCents),
      r.paymentIntentId,
      r.invoiceNumber,
    ]),
  ];
  const csv = lines.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";

  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "orders.exported",
    meta: { rows: rows.length },
  });

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="jnl-orders_${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}