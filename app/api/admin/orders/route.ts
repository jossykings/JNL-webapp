import { NextRequest, NextResponse } from "next/server";
import type { PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { listAdminOrders } from "@/lib/dal/admin-orders";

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
  const result = await listAdminOrders({
    q: params.get("q") ?? undefined,
    paymentStatus: (params.get("paymentStatus") as PaymentStatus) ?? undefined,
    fulfillmentStatus: (params.get("fulfillmentStatus") as FulfillmentStatus) ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
    limit: params.get("limit") ? Number(params.get("limit")) : undefined,
    offset: params.get("offset") ? Number(params.get("offset")) : undefined,
  });
  return NextResponse.json(result);
}