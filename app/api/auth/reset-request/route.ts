import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { resetRequestSchema } from "@/lib/calidations/auth";
import { rateLimit } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/ip";
import { mailConfigured, sendMail } from "@/lib/mail";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = rateLimit({ name: "reset-request", ip, windowMs: 60_000, max: 12 });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  if (!mailConfigured()) {
    return NextResponse.json(
      { error: "Password reset email is not configured on this shop yet. Please contact us." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = resetRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: true });
  }
  const { email } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const token = randomBytes(24).toString("hex");
    const resetTokenHash = createHash("sha256").update(token).digest("hex");
    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetTokenHash,
        resetTokenExpiresAt: new Date(Date.now() + 30 * 60_000),
      },
    });
    await sendMail(user.email, "Reset your password", `Use this code within 30 minutes: ${token}`);
  }

  return NextResponse.json({ ok: true });
}