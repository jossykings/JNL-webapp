import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal/auth";
import { priceLines } from "@/lib/orders/pricing";
import { guestOrderSchema } from "@/lib/validations/checkout";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();

  const body = await request.json().catch(() => null);
  const parsed = guestOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Name, phone, and at least one item are required" }, { status: 400 });
  }
  const { name, phone, items } = parsed.data;

  const { lines, errors } = await priceLines(items);
  if (lines.length === 0) {
    return NextResponse.json({ error: errors[0] ?? "Your cart is empty." }, { status: 422 });
  }

  const subtotalCents = lines.reduce((sum, line) => sum + line.unitCents * line.qty, 0);

  const order = await prisma.order.create({
    data: {
      number: `JNL-LEGACY-${Date.now()}`,
      userId: user?.id ?? null,
      customerName: name,
      customerEmail: user?.email ?? "",
      customerPhone: phone,
      shippingAddress: {},
      method: "card",
      channel: "online",
      paymentStatus: "requires_payment",
      fulfillmentStatus: "unfulfilled",
      subtotalCents,
      shippingCents: 0,
      shippingMethod: "legacy",
      taxCents: 0,
      taxLines: [],
      totalCents: subtotalCents,
      idempotencyKey: `legacy-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      lines: {
        create: lines.map((line) => ({
          productId: line.id,
          name: line.name,
          sku: line.sku,
          qty: line.qty,
          unitCents: line.unitCents,
          lineCents: line.unitCents * line.qty,
          weightKg: line.weightKg,
          category: line.category,
        })),
      },
    },
  });

  return NextResponse.json({ order: { id: order.id, number: order.number } });
}