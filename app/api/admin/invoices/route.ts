import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { createAdminInvoice } from "@/lib/invoices";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const q = request.nextUrl.searchParams.get("q")?.toLowerCase() ?? "";
  const invoices = await prisma.invoice.findMany({ orderBy: { date: "desc" } });
  const filtered = q
    ? invoices.filter((inv) => {
        const snapshot = inv.snapshot as { customer?: { name?: string; email?: string } } | null;
        return [inv.number, inv.orderNumber, snapshot?.customer?.name, snapshot?.customer?.email]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
    : invoices;

  return NextResponse.json({ invoices: filtered });
}

export async function POST(request: NextRequest) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const body = await request.json().catch(() => null);
  if (!body?.userId || !Array.isArray(body.items)) {
    return NextResponse.json({ error: "A customer and at least one line item are required" }, { status: 422 });
  }

  try {
    const invoice = await createAdminInvoice({
      userId: body.userId,
      items: body.items.slice(0, 20).map((item: { description?: string; qty?: number; unitCents?: number }) => ({
        description: String(item.description ?? "").slice(0, 200),
        qty: Math.max(1, Math.min(999, Math.round(Number(item.qty) || 0))),
        unitCents: Math.max(0, Math.round(Number(item.unitCents) || 0)),
      })),
      taxProvince: String(body.taxProvince ?? "").toUpperCase(),
      shippingCents: Math.max(0, Math.round(Number(body.shippingCents) || 0)),
      paymentStatus: body.paymentStatus === "paid" ? "paid" : "unpaid",
      notes: String(body.notes ?? "").slice(0, 800),
      actor: staff.name,
      issueDate: body.issueDate,
      dueDate: body.dueDate,
    });

    await logAudit({
      actor: staff.name,
      actorId: staff.id ?? "",
      role: staff.role,
      action: "invoice.created",
      target: "invoice",
      targetId: invoice.id,
      meta: { number: invoice.number, userId: body.userId, totalCents: invoice.totalCents },
    });

    return NextResponse.json({ invoice });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not create the invoice" },
      { status: 422 }
    );
  }
}