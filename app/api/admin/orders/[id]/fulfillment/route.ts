import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { updateFulfillment } from "@/lib/orders/fulfillment";
import { getAdminOrderDetail } from "@/lib/dal/admin-orders";
import { logAudit } from "@/lib/audit";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body?.fulfillmentStatus) {
    return NextResponse.json({ error: "fulfillmentStatus is required" }, { status: 422 });
  }

  const result = await updateFulfillment(id, {
    to: body.fulfillmentStatus,
    actor: staff.name,
    carrier: body.carrier,
    trackingNumber: body.trackingNumber,
    trackingUrl: body.trackingUrl,
    note: body.note,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 422 });
  }

  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "order.fulfillment_changed",
    target: "order",
    targetId: id,
    meta: { to: body.fulfillmentStatus, trackingNumber: body.trackingNumber ?? "" },
  });

  const order = await getAdminOrderDetail(id);
  return NextResponse.json({ order });
}