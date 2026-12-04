import { prisma } from "../prisma";
import type { PaymentStatus, OrderMethod } from "@prisma/client";

const DAY_MS = 24 * 60 * 60 * 1000;

const NAMED_RANGES: Record<string, { label: string; days: number }> = {
  "7d": { label: "Last 7 days", days: 7 },
  "30d": { label: "Last 30 days", days: 30 },
  "90d": { label: "Last 90 days", days: 90 },
  "180d": { label: "Last 180 days", days: 180 },
  "365d": { label: "Last 365 days", days: 365 },
};

export type SalesRangeInput = { range?: string; from?: string; to?: string };
export type SalesRange = { from: Date | null; to: Date; label: string; key: string };

function dayStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function resolveSalesRange(input: SalesRangeInput): SalesRange {
  if (input.from || input.to) {
    let from = input.from ? new Date(`${input.from}T00:00:00`) : null;
    let to = input.to ? new Date(`${input.to}T23:59:59`) : new Date();
    if (isNaN(to.getTime())) to = new Date();
    if (from && isNaN(from.getTime())) from = null;
    if (from && from.getTime() > to.getTime()) {
      const swap = from;
      from = to;
      to = swap;
    }
    const label = `${from ? dayStr(from) : "start"} to ${dayStr(to)}`;
    return { from, to, label, key: "custom" };
  }
  if (input.range && NAMED_RANGES[input.range]) {
    const { label, days } = NAMED_RANGES[input.range];
    return { from: new Date(Date.now() - days * DAY_MS), to: new Date(), label, key: input.range };
  }
  return { from: null, to: new Date(), label: "All time", key: "all" };
}

export type SalesKpis = {
  orders: number;
  revenueCents: number;
  paidCents: number;
  outstandingCents: number;
  units: number;
  avgOrderCents: number;
  distinctCustomers: number;
  stockUnits: number;
  stockValueCents: number;
};
export type SalesSeriesPoint = { label: string; orders: number; revenueCents: number; units: number };
export type SalesProductBreakdown = {
  id: string;
  name: string;
  category: string;
  priceCents: number;
  qty: number;
  revenueCents: number;
  stock: number;
  stockValueCents: number;
};
export type SalesRecentOrder = {
  id: string;
  number: string;
  createdAt: Date;
  customerName: string;
  totalCents: number;
  paymentStatus: PaymentStatus;
  method: OrderMethod;
  items: number;
};
export type SalesCsvRow = {
  orderId: string;
  number: string;
  date: Date;
  customerName: string;
  email: string;
  phone: string;
  method: OrderMethod;
  paid: boolean;
  paymentStatus: PaymentStatus;
  product: string;
  qty: number | "";
  unitCents: number | "";
  lineCents: number | "";
  totalCents: number;
};
export type PageViewRow = { path: string; hits: number };

export type SalesData = {
  range: SalesRange;
  kpis: SalesKpis;
  byPaymentStatus: Record<string, number>;
  byMethod: Record<string, number>;
  products: SalesProductBreakdown[];
  series: SalesSeriesPoint[];
  recent: SalesRecentOrder[];
  pageViews: PageViewRow[];
  csvRows: SalesCsvRow[];
};

export async function getSalesData(input: SalesRangeInput): Promise<SalesData> {
  const range = resolveSalesRange(input);

  const orders = await prisma.order.findMany({
    where: {
      createdAt: {
        gte: range.from ?? undefined,
        lte: range.to,
      },
    },
    include: { lines: true },
    orderBy: { createdAt: "desc" },
  });

  const revenueCents = orders.reduce((sum, o) => sum + o.totalCents, 0);
  const paidOrders = orders.filter((o) => o.paymentStatus === "paid");
  const paidCents = paidOrders.reduce((sum, o) => sum + o.totalCents, 0);
  const units = orders.reduce((sum, o) => sum + o.lines.reduce((s, l) => s + l.qty, 0), 0);

  const byPaymentStatus: Record<string, number> = {};
  const byMethod: Record<string, number> = {};
  for (const order of orders) {
    byPaymentStatus[order.paymentStatus] = (byPaymentStatus[order.paymentStatus] ?? 0) + 1;
    byMethod[order.method] = (byMethod[order.method] ?? 0) + 1;
  }

  const distinctCustomers = new Set(
    orders.map((o) => (o.customerEmail || o.customerName).toLowerCase()).filter(Boolean)
  ).size;

  const allProducts = await prisma.product.findMany();
  const stockUnits = allProducts.reduce((sum, p) => sum + p.stock, 0);
  const stockValueCents = allProducts.reduce((sum, p) => sum + p.stock * p.priceCents, 0);

  const sold = new Map<string, { qty: number; revenueCents: number }>();
  for (const order of orders) {
    for (const line of order.lines) {
      const entry = sold.get(line.productId) ?? { qty: 0, revenueCents: 0 };
      entry.qty += line.qty;
      entry.revenueCents += line.lineCents;
      sold.set(line.productId, entry);
    }
  }
  const products: SalesProductBreakdown[] = allProducts
    .map((p) => {
      const s = sold.get(p.id) ?? { qty: 0, revenueCents: 0 };
      return {
        id: p.id,
        name: p.name,
        category: p.category,
        priceCents: p.priceCents,
        qty: s.qty,
        revenueCents: s.revenueCents,
        stock: p.stock,
        stockValueCents: p.stock * p.priceCents,
      };
    })
    .sort((a, b) => b.revenueCents - a.revenueCents || b.qty - a.qty || a.name.localeCompare(b.name));

  const toMs = range.to.getTime();
  const firstMs =
    range.from !== null
      ? range.from.getTime()
      : orders.length
        ? Math.min(...orders.map((o) => o.createdAt.getTime()))
        : toMs;
  const spanDays = Math.max(1, Math.ceil((toMs - firstMs) / DAY_MS));
  const bucketDays = spanDays <= 45 ? 1 : spanDays <= 320 ? 7 : 30;
  const stepMs = bucketDays * DAY_MS;

  const series: SalesSeriesPoint[] = [];
  const seriesIndex = new Map<number, SalesSeriesPoint>();
  for (
    let t = Math.floor(firstMs / stepMs) * stepMs;
    t <= toMs && series.length < 400;
    t += stepMs
  ) {
    const point: SalesSeriesPoint = { label: dayStr(new Date(t)), orders: 0, revenueCents: 0, units: 0 };
    seriesIndex.set(t, point);
    series.push(point);
  }
  for (const order of orders) {
    const bucketStart = Math.floor(order.createdAt.getTime() / stepMs) * stepMs;
    const point = seriesIndex.get(bucketStart);
    if (point) {
      point.orders += 1;
      point.revenueCents += order.totalCents;
      point.units += order.lines.reduce((s, l) => s + l.qty, 0);
    }
  }

  const recent: SalesRecentOrder[] = orders.slice(0, 10).map((o) => ({
    id: o.id,
    number: o.number,
    createdAt: o.createdAt,
    customerName: o.customerName,
    totalCents: o.totalCents,
    paymentStatus: o.paymentStatus,
    method: o.method,
    items: o.lines.reduce((s, l) => s + l.qty, 0),
  }));

  const csvRows: SalesCsvRow[] = [];
  for (const order of orders) {
    const base = {
      orderId: order.id,
      number: order.number,
      date: order.createdAt,
      customerName: order.customerName,
      email: order.customerEmail,
      phone: order.customerPhone,
      method: order.method,
      paid: order.paymentStatus === "paid",
      paymentStatus: order.paymentStatus,
      totalCents: order.totalCents,
    };
    if (order.lines.length === 0) {
      csvRows.push({ ...base, product: "", qty: "", unitCents: "", lineCents: "" });
    } else {
      for (const line of order.lines) {
        csvRows.push({
          ...base,
          product: line.name,
          qty: line.qty,
          unitCents: line.unitCents,
          lineCents: line.lineCents,
        });
      }
    }
  }

  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const views = (settings?.views as Record<string, number> | null) ?? {};
  const pageViews: PageViewRow[] = Object.entries(views)
    .map(([path, hits]) => ({ path, hits }))
    .sort((a, b) => b.hits - a.hits);

  return {
    range,
    kpis: {
      orders: orders.length,
      revenueCents,
      paidCents,
      outstandingCents: revenueCents - paidCents,
      units,
      avgOrderCents: orders.length ? Math.round(revenueCents / orders.length) : 0,
      distinctCustomers,
      stockUnits,
      stockValueCents,
    },
    byPaymentStatus,
    byMethod,
    products,
    series,
    recent,
    pageViews,
    csvRows,
  };
}