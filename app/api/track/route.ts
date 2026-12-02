import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const PATH_RE = /^[\w/-]+$/;
const MAX_TRACKED_PATHS = 200;

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const path = typeof body?.path === "string" ? body.path : "";

  if (!PATH_RE.test(path)) {
    return NextResponse.json({ ok: true });
  }

  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const views = (settings?.views as Record<string, number> | null) ?? {};

  if (!(path in views) && Object.keys(views).length >= MAX_TRACKED_PATHS) {
    return NextResponse.json({ ok: true });
  }

  views[path] = (views[path] ?? 0) + 1;

  // The Settings singleton is created by the seed script; if it hasn't run
  // yet in this environment, there's nowhere to record the hit. Treat that
  // as a no-op rather than a 500 -- page-view counts are best-effort and
  // this route shouldn't crash a public, unauthenticated endpoint over a
  // transient pre-seed state that resolves itself once seeding happens.
  try {
    await prisma.settings.update({ where: { id: 1 }, data: { views } });
  } catch (err) {
    const isMissingRecord =
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code: unknown }).code === "P2025";
    if (!isMissingRecord) {
      throw err;
    }
  }

  return NextResponse.json({ ok: true });
}