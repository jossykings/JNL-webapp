import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { quoteSchema } from "@/lib/validations/contact";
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
  const parsed = quoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Name, a contact and project details are required" },
      { status: 400 }
    );
  }
  const { name, email, phone, company, service, province, timeline, details, honeypot } =
    parsed.data;

  if (honeypot) {
    return NextResponse.json({ ok: true });
  }

  await prisma.quote.create({
    data: { name, email, phone, company, service, province, timeline, details, status: "new" },
  });

  return NextResponse.json({ ok: true });
}