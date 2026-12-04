import type { OrderMethod, Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import {
  canPayment,
  applyPaymentStatus,
  CANCELLABLE_FROM,
  addOrderEvent,
  PAYMENT_LABEL,
  canFulfillment,
  applyFulfillmentStatus,
} from "./status";
import { cancelOrderPaymentIntent } from "../payments/provider";
import type { PricedLine } from "./pricing";

type TxClient = Prisma.TransactionClient;

async function nextOrderNumber(tx: TxClient): Promise<string> {
  const settings = await tx.settings.findUnique({ where: { id: 1 } });
  const prefix = settings?.invoicePrefix || "JNL";
  const year = new Date().getFullYear();
  const counter = await tx.counter.upsert({
    where: { key: "order" },
    create: { key: "order", value: 1 },
    update: { value: { increment: 1 } },
  });
  return `${prefix}-${year}-${String(counter.value).padStart(4, "0")}`;
}

export type MakeOrderInput = {
  userId: string;
  method: OrderMethod;
  contact: { name: string; email: string; phone: string };
  address: { street: string; city: string; province: string; postalCode: string };
  quote: {
    lines: PricedLine[];
    subtotalCents: number;
    shippingCents: number;
    shippingMethod: string;
    shippingLabel: string;
    taxCents: number;
    taxLabel: string;
    taxRate: number;
    totalCents: number;
    currency: string;
  };
  idempotencyKey: string;
};

export async function findOrderByIdempotencyKey(userId: string, idempotencyKey: string) {
  return prisma.order.findFirst({ where: { userId, idempotencyKey } });
}

export async function makeOrder(input: MakeOrderInput) {
  return prisma.$transaction(async (tx) => {
    const number = await nextOrderNumber(tx);

    const order = await tx.order.create({
      data: {
        number,
        userId: input.userId,
        customerName: input.contact.name,
        customerEmail: input.contact.email,
        customerPhone: input.contact.phone,
        shippingAddress: {
          name: input.contact.name,
          street: input.address.street,
          city: input.address.city,
          province: input.address.province,
          postalCode: input.address.postalCode,
          country: "CA",
          phone: input.contact.phone,
          email: input.contact.email,
        },
        method: input.method,
        channel: "online",
        paymentStatus: "requires_payment",
        fulfillmentStatus: "unfulfilled",
        subtotalCents: input.quote.subtotalCents,
        shippingCents: input.quote.shippingCents,
        shippingMethod: input.quote.shippingMethod,
        shippingLabel: input.quote.shippingLabel,
        taxCents: input.quote.taxCents,
        taxLabel: input.quote.taxLabel,
        taxRate: input.quote.taxRate,
        taxLines:
          input.quote.taxCents > 0
            ? [{ label: input.quote.taxLabel, rate: input.quote.taxRate, cents: input.quote.taxCents }]
            : [],
        totalCents: input.quote.totalCents,
        currency: input.quote.currency,
        idempotencyKey: input.idempotencyKey,
        lines: {
          create: input.quote.lines.map((line) => ({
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

    for (const line of input.quote.lines) {
      const result = await tx.product.updateMany({
        where: { id: line.id, stock: { gte: line.qty } },
        data: { stock: { decrement: line.qty } },
      });
      if (result.count === 0) {
        throw new Error(`Only a limited quantity of ${line.name} is left in stock.`);
      }
    }

    await tx.orderEvent.create({
      data: { orderId: order.id, type: "created", label: "Order placed", actor: "customer" },
    });
    await tx.orderEvent.create({
      data: { orderId: order.id, type: "payment_pending", label: "Awaiting payment", actor: "system" },
    });

    return order;
  });
}

export async function releaseStock(orderId: string): Promise<void> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { lines: true } });
  if (!order) return;
  for (const line of order.lines) {
    await prisma.product.update({
      where: { id: line.productId },
      data: { stock: { increment: line.qty } },
    });
  }
}

export async function markOrderPaid(orderId: string, actor = "webhook"): Promise<boolean> {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return false;
  if (["paid", "partially_refunded", "refunded"].includes(order.paymentStatus)) return false;
  if (!canPayment(order.paymentStatus, "paid")) return false;
  await applyPaymentStatus(orderId, order.paymentStatus, "paid", actor, "Payment confirmed");
  if (order.userId) {
    await prisma.notification.create({
      data: {
        userId: order.userId,
        type: "payment",
        title: "Payment received",
        body: `We received your payment for order ${order.number}.`,
        orderId: order.id,
      },
    });
  }
  return true;
}

export async function cancelOrderAndReleaseStock(
  orderId: string,
  actor: string,
  opts: { skipProviderCancel?: boolean; note?: string } = {}
): Promise<boolean> {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return false;
  if (order.paymentStatus === "cancelled") return false;
  if (!CANCELLABLE_FROM.includes(order.paymentStatus)) return false;

  // Atomically claim the cancellation: the `where` only matches the exact
  // legal source statuses, so a concurrent caller (another request, or the
  // webhook racing a customer-initiated cancel) can win this update at most
  // once -- only the winner releases stock.
  const claimed = await prisma.order.updateMany({
    where: { id: orderId, paymentStatus: { in: CANCELLABLE_FROM } },
    data: { paymentStatus: "cancelled" },
  });
  if (claimed.count === 0) return false;

  if (!opts.skipProviderCancel && order.paymentIntentId) {
    await cancelOrderPaymentIntent(order.paymentIntentId);
  }

  await addOrderEvent(orderId, {
    type: "payment_cancelled",
    label: PAYMENT_LABEL.cancelled,
    actor,
    note: opts.note ?? "Payment cancelled",
  });
  if (canFulfillment(order.fulfillmentStatus, "cancelled")) {
    await applyFulfillmentStatus(orderId, order.fulfillmentStatus, "cancelled", actor);
  }
  await releaseStock(orderId);
  return true;
}