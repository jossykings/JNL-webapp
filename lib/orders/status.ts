import type { PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { Prisma } from "@prisma/client";

export const PAYMENT_NEXT: Record<PaymentStatus, PaymentStatus[]> = {
  requires_payment: ["processing", "paid", "failed", "cancelled"],
  processing: ["paid", "failed", "cancelled"],
  paid: ["refund_pending", "partially_refunded", "refunded"],
  refund_pending: ["refunded", "partially_refunded", "paid"],
  partially_refunded: ["refunded", "partially_refunded"],
  failed: ["requires_payment", "processing", "paid", "cancelled"],
  cancelled: [],
  refunded: [],
};

export const CANCELLABLE_FROM: PaymentStatus[] = (
  Object.keys(PAYMENT_NEXT) as PaymentStatus[]
).filter((status) => PAYMENT_NEXT[status].includes("cancelled"));

export const FULFILLMENT_NEXT: Record<FulfillmentStatus, FulfillmentStatus[]> = {
  unfulfilled: ["processing", "shipped", "out_for_delivery", "delivered", "cancelled"],
  processing: ["shipped", "out_for_delivery", "delivered", "cancelled"],
  shipped: ["out_for_delivery", "delivered"],
  out_for_delivery: ["delivered", "shipped"],
  delivered: [],
  cancelled: [],
};

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  requires_payment: "Awaiting payment",
  processing: "Payment processing",
  paid: "Paid",
  failed: "Payment failed",
  cancelled: "Payment cancelled",
  refund_pending: "Refund pending",
  partially_refunded: "Partially refunded",
  refunded: "Refunded",
};

export const FULFILLMENT_LABEL: Record<FulfillmentStatus, string> = {
  unfulfilled: "Not fulfilled",
  processing: "Preparing",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export function canPayment(from: PaymentStatus, to: PaymentStatus): boolean {
  return from === to || PAYMENT_NEXT[from].includes(to);
}

export function canFulfillment(from: FulfillmentStatus, to: FulfillmentStatus): boolean {
  return from === to || FULFILLMENT_NEXT[from].includes(to);
}

export async function addOrderEvent(
  orderId: string,
  entry: { type: string; label: string; actor?: string; note?: string; meta?: Record<string, unknown> }
): Promise<void> {
  await prisma.orderEvent.create({
    data: {
      orderId,
      type: entry.type,
      label: entry.label,
      actor: entry.actor ?? "system",
      note: entry.note ?? "",
      meta: entry.meta as Prisma.InputJsonObject ?? undefined,
    },
  });
}

export async function applyPaymentStatus(
  orderId: string,
  currentStatus: PaymentStatus,
  to: PaymentStatus,
  actor = "system",
  note = ""
): Promise<void> {
  if (!canPayment(currentStatus, to)) {
    throw new Error(`Cannot move payment from ${currentStatus} to ${to}`);
  }
  await prisma.order.update({ where: { id: orderId }, data: { paymentStatus: to } });
  await addOrderEvent(orderId, { type: `payment_${to}`, label: PAYMENT_LABEL[to], actor, note });
}

export async function applyFulfillmentStatus(
  orderId: string,
  currentStatus: FulfillmentStatus,
  to: FulfillmentStatus,
  actor = "system",
  note = ""
): Promise<void> {
  if (!canFulfillment(currentStatus, to)) {
    throw new Error(`Cannot move fulfillment from ${currentStatus} to ${to}`);
  }
  await prisma.order.update({ where: { id: orderId }, data: { fulfillmentStatus: to } });
  await addOrderEvent(orderId, {
    type: `fulfillment_${to}`,
    label: FULFILLMENT_LABEL[to],
    actor,
    note,
  });
}