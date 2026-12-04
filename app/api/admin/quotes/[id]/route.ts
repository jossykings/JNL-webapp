import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { updateQuoteStatus, QUOTE_STATUSES } from "@/lib/dal/admin-quotes";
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

  const body = await request.json().catch(() => null);
  const status = body?.status;
  if (!QUOTE_STATUSES.includes(status)) {
    return NextResponse.json({ error: "Unknown quote status" }, { status: 422 });
  }

  const { id } = await params;
  const quote = await updateQuoteStatus(id, status);
  if (!quote) {
    return NextResponse.json({ error: "Quote not found" }, { status: 404 });
  }

  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "quote.status_changed",
    target: "quote",
    targetId: quote.id,
    meta: { status },
  });

  return NextResponse.json({ quote });
}