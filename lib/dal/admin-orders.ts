import { prisma } from "../prisma";
import type { PaymentStatus, FulfillmentStatus, Prisma } from "@prisma/client";

export type AdminOrderFilters = {
  q?: string;
  paymentStatus?: PaymentStatus;
  fulfillmentStatus?: FulfillmentStatus;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
};

function buildWhere(filters: AdminOrderFilters): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {};
  if (filters.q) {
    const term = filters.q;
    where.OR = [
      { number: { contains: term, mode: "insensitive" } },
      { id: { contains: term, mode: "insensitive" } },
      { customerName: { contains: term, mode: "insensitive" } },
      { customerEmail: { contains: term, mode: "insensitive" } },
      { customerPhone: { contains: term, mode: "insensitive" } },
    ];
  }
  if (filters.paymentStatus) where.paymentStatus = filters.paymentStatus;
  if (filters.fulfillmentStatus) where.fulfillmentStatus = filters.fulfillmentStatus;
  if (filters.from || filters.to) {
    where.createdAt = {
      gte: filters.from ? new Date(`${filters.from}T00:00:00`) : undefined,
      lte: filters.to ? new Date(`${filters.to}T23:59:59`) : undefined,
    };
  }
  return where;
}

export type AdminOrderRow = {
  id: string;
  number: string;
  createdAt: Date;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  totalCents: number;
  currency: string;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  method: string;
  invoiceId: string;
  itemCount: number;
  itemSummary: string;
  lastPaymentError: string;
};

export async function listAdminOrders(
  filters: AdminOrderFilters
): Promise<{ total: number; orders: AdminOrderRow[] }> {
  const where = buildWhere(filters);
  const limit = Math.min(500, Math.max(1, filters.limit ?? 100));
  const offset = Math.max(0, filters.offset ?? 0);

  const [total, orders] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: offset,
      take: limit,
      include: { lines: true },
    }),
  ]);

  return {
    total,
    orders: orders.map((o) => ({
      id: o.id,
      number: o.number,
      createdAt: o.createdAt,
      customerName: o.customerName,
      customerEmail: o.customerEmail,
      customerPhone: o.customerPhone,
      totalCents: o.totalCents,
      currency: o.currency,
      paymentStatus: o.paymentStatus,
      fulfillmentStatus: o.fulfillmentStatus,
      method: o.method,
      invoiceId: o.invoiceId,
      itemCount: o.lines.reduce((s, l) => s + l.qty, 0),
      itemSummary: o.lines.map((l) => `${l.qty}× ${l.name}`).join(", ").slice(0, 180),
      lastPaymentError: o.lastPaymentError,
    })),
  };
}

export type AdminOrderDetail = Awaited<ReturnType<typeof getAdminOrderDetail>>;

export async function getAdminOrderDetail(id: string) {
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      lines: true,
      events: { orderBy: { at: "asc" } },
      shipment: { include: { trackingEvents: { orderBy: { at: "asc" } } } },
    },
  });
  if (!order) return null;

  const [invoice, auditEntries, customerAccount] = await Promise.all([
    order.invoiceId ? prisma.invoice.findUnique({ where: { id: order.invoiceId } }) : null,
    prisma.auditLog.findMany({
      where: { target: "order", targetId: order.id },
      orderBy: { at: "desc" },
      take: 50,
    }),
    order.userId ? prisma.user.findUnique({ where: { id: order.userId } }) : null,
  ]);

  return {
    ...order,
    invoice,
    auditEntries,
    customerAccount: customerAccount
      ? { id: customerAccount.id, name: customerAccount.name, email: customerAccount.email }
      : null,
  };
}

export type AdminOrderCsvRow = {
  id: string;
  number: string;
  createdAt: Date;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  currency: string;
  refundedCents: number;
  paymentIntentId: string;
  invoiceNumber: string;
};

export async function getAdminOrderCsvRows(filters: AdminOrderFilters): Promise<AdminOrderCsvRow[]> {
  const where = buildWhere(filters);
  const orders = await prisma.order.findMany({ where, orderBy: { createdAt: "desc" } });

  const invoiceIds = orders.map((o) => o.invoiceId).filter(Boolean);
  const invoices = invoiceIds.length
    ? await prisma.invoice.findMany({ where: { id: { in: invoiceIds } } })
    : [];
  const invoiceNumberById = new Map(invoices.map((inv) => [inv.id, inv.number]));

  return orders.map((o) => ({
    id: o.id,
    number: o.number,
    createdAt: o.createdAt,
    customerName: o.customerName,
    customerEmail: o.customerEmail,
    customerPhone: o.customerPhone,
    paymentStatus: o.paymentStatus,
    fulfillmentStatus: o.fulfillmentStatus,
    subtotalCents: o.subtotalCents,
    discountCents: o.discountCents,
    shippingCents: o.shippingCents,
    taxCents: o.taxCents,
    totalCents: o.totalCents,
    currency: o.currency,
    refundedCents: o.refundedCents,
    paymentIntentId: o.paymentIntentId,
    // The fix: legacy's export always read a field (invoiceNumber) that's
    // never actually set on the order, so it was permanently blank. This
    // looks up the real invoice via invoiceId instead.
    invoiceNumber: o.invoiceId ? invoiceNumberById.get(o.invoiceId) ?? "" : "",
  }));
}