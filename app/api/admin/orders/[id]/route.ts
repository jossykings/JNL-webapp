import { NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { getAdminOrderDetail } from "@/lib/dal/admin-orders";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const order = await getAdminOrderDetail(id);
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }
  return NextResponse.json({ order });
}