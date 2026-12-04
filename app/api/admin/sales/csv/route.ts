import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { getSalesData } from "@/lib/dal/admin-sales";

function cell(value: unknown): string {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

export async function GET(request: NextRequest) {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const params = request.nextUrl.searchParams;
  const data = await getSalesData({
    range: params.get("range") ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
  });

  const head = [
    "Order ID",
    "Date",
    "Customer",
    "Email",
    "Phone",
    "Method",
    "Paid",
    "Status",
    "Product",
    "Qty",
    "Unit price",
    "Line total",
    "Order total",
  ];
  const rows = data.csvRows.map((r) => [
    r.number,
    r.date.toISOString().slice(0, 10),
    r.customerName,
    r.email,
    r.phone,
    r.method,
    r.paid ? "yes" : "no",
    r.paymentStatus,
    r.product,
    r.qty,
    r.unitCents === "" ? "" : dollars(r.unitCents),
    r.lineCents === "" ? "" : dollars(r.lineCents),
    dollars(r.totalCents),
  ]);

  const lines: (string | number)[][] = [head, ...rows, [], ["SUMMARY", "", data.range.label]];
  lines.push(["Orders", data.kpis.orders]);
  lines.push(["Units sold", data.kpis.units]);
  lines.push(["Gross revenue", dollars(data.kpis.revenueCents)]);
  lines.push(["Paid", dollars(data.kpis.paidCents)]);
  lines.push(["Outstanding (amount left)", dollars(data.kpis.outstandingCents)]);
  lines.push(["Average order value", dollars(data.kpis.avgOrderCents)]);
  lines.push(["Products in stock (units)", data.kpis.stockUnits]);
  lines.push(["Stock value", dollars(data.kpis.stockValueCents)]);
  for (const [status, count] of Object.entries(data.byPaymentStatus)) {
    lines.push([`Orders: ${status}`, count]);
  }

  const csv = lines.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
  const fname = `sales-report_${data.range.key}_${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fname}"`,
    },
  });
}