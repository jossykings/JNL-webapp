import { NextResponse } from "next/server";
import { createReadStream, existsSync } from "node:fs";
import path from "node:path";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

const INVOICE_STORAGE_DIR =
  process.env.INVOICE_STORAGE_DIR || path.join(process.cwd(), "storage", "invoices");

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const invoice = await prisma.invoice.findUnique({ where: { id } });
  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  const filePath = path.join(INVOICE_STORAGE_DIR, invoice.file);
  if (!existsSync(filePath)) {
    return NextResponse.json({ error: "Invoice file missing" }, { status: 404 });
  }

  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "invoice.downloaded",
    target: "invoice",
    targetId: invoice.id,
  });

  const nodeStream = createReadStream(filePath);
  const webStream = new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream.on("data", (chunk) => controller.enqueue(chunk as Uint8Array));
      nodeStream.on("end", () => controller.close());
      nodeStream.on("error", (err) => controller.error(err));
    },
    cancel() {
      nodeStream.destroy();
    },
  });

  return new NextResponse(webStream, {
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${invoice.number}.pdf"`,
    },
  });
}