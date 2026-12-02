import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { signCustomerSession, setCustomerSessionCookie } from "@/lib/auth/session";
import { registerSchema } from "@/lib/calidations/auth";
import { rateLimit } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/ip";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = rateLimit({ name: "register", ip, windowMs: 60_000, max: 8 });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Name, valid email and a password of 8+ characters are required" },
      { status: 400 }
    );
  }
  const { name, email, password } = parsed.data;

  const [existingUser, existingStaff] = await Promise.all([
    prisma.user.findUnique({ where: { email } }),
    prisma.staff.findUnique({ where: { email } }),
  ]);
  if (existingUser || existingStaff) {
    return NextResponse.json({ error: "That email is already registered" }, { status: 400 });
  }

  const user = await prisma.user.create({
    data: { name, email, passwordHash: hashPassword(password) },
  });

  const token = await signCustomerSession({ sub: user.id, tv: user.tokenVersion });
  await setCustomerSessionCookie(token);

  return NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email, phone: user.phone },
  });
}