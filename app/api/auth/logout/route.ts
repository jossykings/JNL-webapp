import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal/auth";
import { clearCustomerSessionCookie } from "@/lib/auth/session";

export async function POST() {
  const user = await getCurrentUser();
  if (user) {
    await prisma.user.update({
      where: { id: user.id },
      data: { tokenVersion: { increment: 1 } },
    });
  }
  await clearCustomerSessionCookie();
  return NextResponse.json({ ok: true });
}