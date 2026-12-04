import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { getAdminSettings, updateAdminSettings } from "@/lib/dal/admin-settings";
import { settingsUpdateSchema } from "@/lib/validations/admin-settings";
import { logAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  const settings = await getAdminSettings();
  return NextResponse.json({ settings });
}

export async function PATCH(request: NextRequest) {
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
  const parsed = settingsUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings update" }, { status: 422 });
  }

  const settings = await updateAdminSettings(parsed.data);
  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "settings.saved",
    target: "settings",
    targetId: "1",
  });
  return NextResponse.json({ settings });
}