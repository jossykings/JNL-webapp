import { NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { listAdminQuotes } from "@/lib/dal/admin-quotes";

export async function GET() {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  const quotes = await listAdminQuotes();
  return NextResponse.json({ quotes });
}