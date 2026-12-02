import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { messageSchema } from "@/lib/validations/contact";
import { rateLimit } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/ip";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = rateLimit({ name: "public-form", ip, windowMs: 60_000, max: 20 });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = messageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Name, email and message are required" },
      { status: 400 }
    );
  }
  const { name, email, body: messageBody, honeypot } = parsed.data;

  if (honeypot) {
    return NextResponse.json({ ok: true });
  }

  await prisma.message.create({
    data: { name, email, message: messageBody, status: "new" },
  });

  return NextResponse.json({ ok: true });
}