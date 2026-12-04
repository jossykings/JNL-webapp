import { prisma } from "../prisma";
import { logAudit } from "../audit";
import { markOrderPaid, cancelOrderAndReleaseStock } from "../orders/create";
import { canPayment, applyPaymentStatus } from "../orders/status";

export type PaymentEventType =
  | "payment_intent.succeeded"
  | "payment_intent.processing"
  | "payment_intent.requires_action"
  | "payment_intent.payment_failed"
  | "payment_intent.canceled";

export type PaymentEventInput = {
  id: string;
  type: PaymentEventType;
  orderId: string;
  intentId: string;
  lastError?: string;
};

export async function processPaymentEvent(
  event: PaymentEventInput
): Promise<{ duplicate: boolean; outcome: string }> {
  const existing = await prisma.webhookEvent.findUnique({ where: { id: event.id } });
  if (existing) {
    return { duplicate: true, outcome: existing.outcome };
  }
  await prisma.webhookEvent.create({ data: { id: event.id, type: event.type, processed: false } });

  let outcome = "ignored";
  const order = await prisma.order.findUnique({ where: { id: event.orderId } });

  if (order) {
    switch (event.type) {
      case "payment_intent.succeeded": {
        if (["paid", "partially_refunded", "refunded"].includes(order.paymentStatus)) {
          outcome = "already_paid";
        } else if (!canPayment(order.paymentStatus, "paid")) {
          await logAudit({
            actor: "webhook",
            action: "payment.late_success",
            target: "order",
            targetId: order.id,
            meta: { intentId: event.intentId, status: order.paymentStatus },
          });
          outcome = "late_success_reconcile";
        } else {
          outcome = (await markOrderPaid(order.id, "webhook")) ? "order_paid" : "already_paid";
        }
        break;
      }
      case "payment_intent.processing": {
        if (canPayment(order.paymentStatus, "processing")) {
          await applyPaymentStatus(
            order.id,
            order.paymentStatus,
            "processing",
            "webhook",
            "Provider is processing the payment"
          );
          outcome = "processing";
        }
        break;
      }
      case "payment_intent.requires_action": {
        await prisma.order.update({ where: { id: order.id }, data: { requiresAction: true } });
        outcome = "requires_action";
        break;
      }
      case "payment_intent.payment_failed": {
        const message = (event.lastError || "Payment failed").slice(0, 200);
        await prisma.order.update({ where: { id: order.id }, data: { lastPaymentError: message } });
        if (canPayment(order.paymentStatus, "failed")) {
          await applyPaymentStatus(order.id, order.paymentStatus, "failed", "webhook", message);
        }
        if (order.userId) {
          await prisma.notification.create({
            data: {
              userId: order.userId,
              type: "payment",
              title: "Payment failed",
              body: `We could not process the payment for order ${order.number}. You can try again with another card.`,
              orderId: order.id,
            },
          });
        }
        outcome = "payment_failed";
        break;
      }
      case "payment_intent.canceled": {
        const cancelled = await cancelOrderAndReleaseStock(order.id, "webhook", {
          skipProviderCancel: true,
          note: "Payment cancelled",
        });
        outcome = cancelled ? "cancelled" : "already_cancelled";
        break;
      }
    }
  }

  await prisma.webhookEvent.update({ where: { id: event.id }, data: { processed: true, outcome } });
  return { duplicate: false, outcome };
}