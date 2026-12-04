import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { getSalesData } from "@/lib/dal/admin-sales";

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

  return NextResponse.json({
    range: data.range,
    kpis: data.kpis,
    byPaymentStatus: data.byPaymentStatus,
    byMethod: data.byMethod,
    products: data.products,
    series: data.series,
    recent: data.recent,
    pageViews: data.pageViews,
  });
}