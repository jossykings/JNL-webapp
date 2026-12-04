import { NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const users = await prisma.user.findMany({ select: { id: true, name: true, email: true } });
  users.sort((a, b) => a.name.localeCompare(b.name));
  return NextResponse.json({ customers: users });
}