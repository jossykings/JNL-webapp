import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth/password";
import { signStaffSession, setStaffSessionCookie } from "@/lib/auth/session";
import { adminLoginSchema } from "@/lib/calidations/auth";
import { getClientIp } from "@/lib/security/ip";

const tries = new Map<string, number[]>();
const LOCKOUT_WINDOW_MS = 15 * 60_000;
const LOCKOUT_MAX_ATTEMPTS = 8;

function checkLockout(ip: string): boolean {
  const now = Date.now();
  const attempts = (tries.get(ip) || []).filter((t) => now - t < LOCKOUT_WINDOW_MS);
  tries.set(ip, attempts);
  return attempts.length < LOCKOUT_MAX_ATTEMPTS;
}

function recordAttempt(ip: string) {
  const attempts = tries.get(ip) || [];
  attempts.push(Date.now());
  tries.set(ip, attempts);
}

function clearAttempts(ip: string) {
  tries.set(ip, []);
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  if (!checkLockout(ip)) {
    return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    recordAttempt(ip);
    return NextResponse.json({ error: "Wrong email or password" }, { status: 401 });
  }
  const { email, password } = parsed.data;

  if (email) {
    const staff = await prisma.staff.findUnique({ where: { email } });
    if (!staff || !verifyPassword(password, staff.passwordHash)) {
      recordAttempt(ip);
      return NextResponse.json({ error: "Wrong email or password" }, { status: 401 });
    }
    clearAttempts(ip);
    const token = await signStaffSession({ sub: staff.id, tv: staff.tokenVersion, role: staff.role });
    await setStaffSessionCookie(token);
    return NextResponse.json({ role: staff.role, name: staff.name });
  }

  const masterPassword = process.env.ADMIN_PASSWORD || "";
  const a = Buffer.from(password);
  const b = Buffer.from(masterPassword);
  const ok = !!masterPassword && a.length === b.length && timingSafeEqual(a, b);
  if (!ok) {
    recordAttempt(ip);
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  clearAttempts(ip);
  const token = await signStaffSession({ role: "super" });
  await setStaffSessionCookie(token);
  return NextResponse.json({ role: "super", name: "Super admin" });
}