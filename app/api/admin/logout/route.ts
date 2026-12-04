import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStaff } from "@/lib/dal/auth";
import { clearStaffSessionCookie } from "@/lib/auth/session";

export async function POST() {
  const staff = await getCurrentStaff();
  if (staff?.id) {
    await prisma.staff.update({
      where: { id: staff.id },
      data: { tokenVersion: { increment: 1 } },
    });
  }
  await clearStaffSessionCookie();
  return NextResponse.json({ ok: true });
}