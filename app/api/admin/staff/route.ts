import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { staffCreateSchema } from "@/lib/validations/auth";
import { logAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/security/ip";

export async function POST(request: NextRequest) {
  let actingStaff;
  try {
    actingStaff = await requireStaff("super");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const body = await request.json().catch(() => null);
  const parsed = staffCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Name, valid email and a password of 8+ characters are required" },
      { status: 400 }
    );
  }
  const { name, email, password, role } = parsed.data;

  const [existingStaff, existingUser] = await Promise.all([
    prisma.staff.findUnique({ where: { email } }),
    prisma.user.findUnique({ where: { email } }),
  ]);
  if (existingStaff || existingUser) {
    return NextResponse.json({ error: "That email is already registered" }, { status: 400 });
  }

  const staff = await prisma.staff.create({
    data: { name, email, passwordHash: hashPassword(password), role },
  });

  await logAudit({
    actor: actingStaff.name,
    actorId: actingStaff.id ?? "",
    role: actingStaff.role,
    action: "staff.created",
    target: "staff",
    targetId: staff.id,
    ip: getClientIp(request),
    meta: { email: staff.email, role: staff.role },
  });

  return NextResponse.json({
    staff: { id: staff.id, name: staff.name, email: staff.email, role: staff.role },
  });
}