import { prisma } from "../prisma";
import type { PaymentStatus, FulfillmentStatus, OrderMethod } from "@prisma/client";

export type OrderSummary = {
  id: string;
  number: string;
  createdAt: Date;
  itemCount: number;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  totalCents: number;
  currency: string;
};

export async function getOrdersForUser(userId: string): Promise<OrderSummary[]> {
  const orders = await prisma.order.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { lines: true } } },
  });
  return orders.map((order) => ({
    id: order.id,
    number: order.number,
    createdAt: order.createdAt,
    itemCount: order._count.lines,
    paymentStatus: order.paymentStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    totalCents: order.totalCents,
    currency: order.currency,
  }));
}

export type OrderDetailLine = {
  id: string;
  name: string;
  sku: string;
  qty: number;
  lineCents: number;
};

export type OrderDetailEvent = {
  id: string;
  type: string;
  label: string;
  actor: string;
  note: string;
  at: Date;
};

export type OrderShipment = {
  carrier: string;
  trackingNumber: string;
  trackingUrl: string;
  trackingEvents: { label: string; at: Date; source: string }[];
};

export type OrderDetail = {
  id: string;
  number: string;
  createdAt: Date;
  method: OrderMethod;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  lastPaymentError: string;
  subtotalCents: number;
  shippingCents: number;
  shippingLabel: string;
  taxCents: number;
  taxLabel: string;
  totalCents: number;
  currency: string;
  estimateDeliveryAt: string;
  invoiceId: string;
  shippingAddress: { name: string; street: string; city: string; province: string; postalCode: string };
  lines: OrderDetailLine[];
  events: OrderDetailEvent[];
  shipment: OrderShipment | null;
};

export async function getOrderDetailForUser(
  userId: string,
  orderId: string
): Promise<OrderDetail | null> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    include: {
      lines: true,
      events: { orderBy: { at: "asc" } },
      shipment: { include: { trackingEvents: { orderBy: { at: "asc" } } } },
    },
  });
  if (!order) return null;

  const address = order.shippingAddress as {
    name?: string;
    street?: string;
    city?: string;
    province?: string;
    postalCode?: string;
  };

  return {
    id: order.id,
    number: order.number,
    createdAt: order.createdAt,
    method: order.method,
    paymentStatus: order.paymentStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    lastPaymentError: order.lastPaymentError,
    subtotalCents: order.subtotalCents,
    shippingCents: order.shippingCents,
    shippingLabel: order.shippingLabel,
    taxCents: order.taxCents,
    taxLabel: order.taxLabel,
    totalCents: order.totalCents,
    currency: order.currency,
    estimateDeliveryAt: order.estimateDeliveryAt,
    invoiceId: order.invoiceId,
    shippingAddress: {
      name: address.name ?? "",
      street: address.street ?? "",
      city: address.city ?? "",
      province: address.province ?? "",
      postalCode: address.postalCode ?? "",
    },
    lines: order.lines.map((line) => ({
      id: line.id,
      name: line.name,
      sku: line.sku,
      qty: line.qty,
      lineCents: line.lineCents,
    })),
    events: order.events.map((event) => ({
      id: event.id,
      type: event.type,
      label: event.label,
      actor: event.actor,
      note: event.note,
      at: event.at,
    })),
    shipment: order.shipment
      ? {
          carrier: order.shipment.carrier,
          trackingNumber: order.shipment.trackingNumber,
          trackingUrl: order.shipment.trackingUrl,
          trackingEvents: order.shipment.trackingEvents.map((event) => ({
            label: event.label,
            at: event.at,
            source: event.source,
          })),
        }
      : null,
  };
}