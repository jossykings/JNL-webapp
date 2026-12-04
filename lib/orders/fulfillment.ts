import type { FulfillmentStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { canFulfillment, applyFulfillmentStatus } from "./status";

const SHIPPED_LIKE: FulfillmentStatus[] = ["shipped", "out_for_delivery", "delivered"];

export type UpdateFulfillmentInput = {
  to: FulfillmentStatus;
  actor: string;
  carrier?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  note?: string;
};

export type FulfillmentResult = { ok: true } | { ok: false; error: string };

export async function updateFulfillment(
  orderId: string,
  input: UpdateFulfillmentInput
): Promise<FulfillmentResult> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { shipment: true } });
  if (!order) return { ok: false, error: "Order not found" };

  if (!canFulfillment(order.fulfillmentStatus, input.to)) {
    return { ok: false, error: `Cannot move fulfillment from ${order.fulfillmentStatus} to ${input.to}` };
  }

  const trackingNumber = input.trackingNumber?.trim() ?? "";
  const hasExistingTracking = !!order.shipment?.trackingNumber;
  if (SHIPPED_LIKE.includes(input.to) && !trackingNumber && !hasExistingTracking) {
    return { ok: false, error: "A tracking number is required to mark an order shipped." };
  }

  const trackingUrl = input.trackingUrl?.trim() ?? "";
  if (trackingUrl && !/^https?:\/\//i.test(trackingUrl)) {
    return { ok: false, error: "Tracking URL must start with http(s)://" };
  }

  await applyFulfillmentStatus(orderId, order.fulfillmentStatus, input.to, input.actor, input.note ?? "");

  const carrier = input.carrier?.trim() ?? "";
  if (trackingNumber) {
    const shipment = await prisma.shipment.upsert({
      where: { orderId },
      create: { orderId, carrier, trackingNumber, trackingUrl, status: input.to },
      update: { carrier: carrier || undefined, trackingNumber, trackingUrl: trackingUrl || undefined, status: input.to },
    });
    if (input.to === "shipped") {
      await prisma.trackingEvent.create({
        data: {
          shipmentId: shipment.id,
          status: "shipped",
          label: `Handed to ${carrier || "carrier"}`,
          source: "admin",
        },
      });
    }
  } else if (order.shipment && (carrier || trackingUrl)) {
    await prisma.shipment.update({
      where: { orderId },
      data: {
        carrier: carrier || order.shipment.carrier,
        trackingUrl: trackingUrl || order.shipment.trackingUrl,
      },
    });
  }

  if (input.to === "shipped" && !order.estimateDeliveryAt) {
    const days = Number(order.shippingLabel.match(/(\d+)/)?.[1]) || 5;
    const estimate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    await prisma.order.update({ where: { id: orderId }, data: { estimateDeliveryAt: estimate.toISOString() } });
  }

  return { ok: true };
}

export type AddTrackingEventInput = {
  status?: string;
  description?: string;
  location?: string;
  actor?: string;
};

export async function addTrackingEvent(
  orderId: string,
  input: AddTrackingEventInput
): Promise<FulfillmentResult> {
  const shipment = await prisma.shipment.findUnique({ where: { orderId } });
  if (!shipment) {
    return { ok: false, error: "Add a tracking number before adding tracking events" };
  }

  const description = input.description?.trim() ?? "";
  const status = input.status?.trim() ?? "";
  if (!description && !status) {
    return { ok: false, error: "Enter a tracking description" };
  }

  await prisma.trackingEvent.create({
    data: {
      shipmentId: shipment.id,
      status,
      label: description || status,
      source: "admin",
    },
  });

  const { addOrderEvent } = await import("./status");
  await addOrderEvent(orderId, {
    type: "tracking",
    label: description || status,
    actor: input.actor ?? "admin",
    note: "Entered manually (not a carrier event)",
  });

  return { ok: true };
}