import { NextRequest, NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { getCheckoutConfig } from "@/lib/dal/checkout-config";
import { quote } from "@/lib/orders/pricing";
import { makeOrder, findOrderByIdempotencyKey } from "@/lib/orders/create";
import { createOrderPaymentIntent } from "@/lib/payments/provider";
import { isSandboxMode } from "@/lib/payments/provider-mode";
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
    if (existing.method === "bank") {
      return NextResponse.json({
        order: { id: existing.id, number: existing.number },
        mode: "pay_later",
        replayed: true,
      });
    }
    const intent = await prisma.paymentIntent.findFirst({ where: { orderId: existing.id } });
    return NextResponse.json({
      order: { id: existing.id, number: existing.number },
      paymentIntentId: intent?.id ?? "",
      clientSecret: intent?.clientSecret ?? "",
      mode: intent?.sandbox ? "sandbox" : "stripe",
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY ?? "",
      replayed: true,
    });
  }

  const body = await request.json().catch(() => null);
  const parsed = checkoutRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid checkout request" }, { status: 422 });
  }
  const { items, postalCode, province, method, paymentMethod, contact, address } = parsed.data;

  const config = await getCheckoutConfig();
  const q = await quote({ items, postalCode, province, method }, config);

  if (!q.ok || !q.addressReady || !q.serviceable) {
    return NextResponse.json({ error: q.error || "Unable to complete checkout" }, { status: 422 });
  }

  let order;
  try {
    order = await makeOrder({
      userId: user.id,
      method: paymentMethod === "bank" ? "bank" : "card",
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

  if (paymentMethod === "bank") {
    return NextResponse.json({
      order: { id: order.id, number: order.number },
      mode: "pay_later",
    });
  }

  const intent = await createOrderPaymentIntent({
    orderId: order.id,
    amountCents: order.totalCents,
    currency: order.currency,
    userId: user.id,
    description: `Order ${order.number}`,
    receiptEmail: contact.email,
  });

  await prisma.order.update({ where: { id: order.id }, data: { paymentIntentId: intent.id } });

  return NextResponse.json({
    order: { id: order.id, number: order.number },
    paymentIntentId: intent.id,
    clientSecret: intent.clientSecret,
    mode: isSandboxMode() ? "sandbox" : "stripe",
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY ?? "",
  });
}