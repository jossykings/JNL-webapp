import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookSignature } from "@/lib/payments/webhook-verify";
import { processPaymentEvent, type PaymentEventType } from "@/lib/payments/events";

const HANDLED_TYPES: PaymentEventType[] = [
  "payment_intent.succeeded",
  "payment_intent.processing",
  "payment_intent.requires_action",
  "payment_intent.payment_failed",
  "payment_intent.canceled",
];

type StripeEventObject = {
  id: string;
  metadata?: Record<string, string>;
  last_payment_error?: { message?: string };
};

export async function POST(request: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Webhooks are not configured" }, { status: 404 });
  }

  const rawBody = await request.text();
  const signatureHeader = request.headers.get("stripe-signature");

  let event;
  try {
    event = verifyWebhookSignature(rawBody, signatureHeader, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  if (!HANDLED_TYPES.includes(event.type as PaymentEventType)) {
    return NextResponse.json({ ok: true, outcome: "ignored" });
  }

  const data = event.data as { object?: StripeEventObject } | undefined;
  const object = data?.object;
  const orderId = object?.metadata?.orderId;
  if (!object || !orderId) {
    return NextResponse.json({ ok: true, outcome: "ignored" });
  }

  const result = await processPaymentEvent({
    id: event.id,
    type: event.type as PaymentEventType,
    orderId,
    intentId: object.id,
    lastError: object.last_payment_error?.message,
  });

  return NextResponse.json({ ok: true, ...result });
}