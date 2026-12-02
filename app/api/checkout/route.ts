import { NextRequest, NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { getCheckoutConfig } from "@/lib/dal/checkout-config";
import { quote } from "@/lib/orders/pricing";
import { makeOrder, findOrderByIdempotencyKey } from "@/lib/orders/create";
import { createSandboxIntent } from "@/lib/payments/sandbox";
import { checkoutRequestSchema } from "@/lib/validations/checkout";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const idempotencyKey = request.headers.get("Idempotency-Key");
  if (!idempotencyKey) {
    return NextResponse.json({ error: "Missing Idempotency-Key header" }, { status: 400 });
  }

  const existing = await findOrderByIdempotencyKey(user.id, idempotencyKey);
  if (existing) {
    const intent = await prisma.paymentIntent.findFirst({ where: { orderId: existing.id } });
    return NextResponse.json({
      order: { id: existing.id, number: existing.number },
      paymentIntentId: intent?.id ?? "",
      clientSecret: intent?.clientSecret ?? "",
      mode: "sandbox",
      replayed: true,
    });
  }

  const body = await request.json().catch(() => null);
  const parsed = checkoutRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid checkout request" }, { status: 422 });
  }
  const { items, postalCode, province, method, contact, address } = parsed.data;

  const config = await getCheckoutConfig();
  const q = await quote({ items, postalCode, province, method }, config);

  if (!q.ok || !q.addressReady || !q.serviceable) {
    return NextResponse.json({ error: q.error || "Unable to complete checkout" }, { status: 422 });
  }

  let order;
  try {
    order = await makeOrder({
      userId: user.id,
      contact,
      address: { ...address, postalCode: q.postalCode, province: q.province },
      quote: q,
      idempotencyKey,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to complete checkout" },
      { status: 422 }
    );
  }

  const intent = await createSandboxIntent({
    orderId: order.id,
    amountCents: order.totalCents,
    currency: order.currency,
  });

  await prisma.order.update({ where: { id: order.id }, data: { paymentIntentId: intent.id } });

  return NextResponse.json({
    order: { id: order.id, number: order.number },
    paymentIntentId: intent.id,
    clientSecret: intent.clientSecret,
    mode: "sandbox",
  });
}