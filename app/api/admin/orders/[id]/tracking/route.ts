import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { addTrackingEvent } from "@/lib/orders/fulfillment";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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

  const result = await addTrackingEvent(id, {
    status: body?.status,
    description: body?.description,
    location: body?.location,
    actor: staff.name,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 409 });
  }

  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "order.tracking_added",
    target: "order",
    targetId: id,
    meta: { status: body?.status ?? "", description: body?.description ?? "" },
  });

  return NextResponse.json({ ok: true });
}