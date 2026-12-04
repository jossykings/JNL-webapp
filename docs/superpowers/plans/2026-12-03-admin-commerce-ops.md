# Admin Dashboard — Commerce Operations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the admin dashboard's six commerce-operations tabs — Sales, Products, Orders, Invoices, Payments, Quotes — as a server-component dashboard under `/admin`, including the invoice/receipt PDF generation infrastructure this phase is the first to need.

**Architecture:** New `app/admin/layout.tsx` dashboard shell (nav, staff identity, sign-out), one server-component page per tab fetching through a dedicated `lib/dal/admin-*.ts` module, dedicated REST-style API routes under `/api/admin/*` for every mutation and CSV/PDF export (not the single mega-blob `/api/admin/data` endpoint legacy used). Reuses the order/payment state machine, tax tables, and `Counter`-based numbering already built in earlier phases. Refunds and credit notes are cut per the amended spec — neither is built here.

**Tech Stack:** Next.js (App Router), Prisma, Zod, `pdfkit` (new dependency, for invoice and receipt PDFs).

**Reference spec:** `docs/superpowers/specs/2026-12-01-admin-commerce-ops-design.md` (as amended 2026-12-03 to cut refunds/credit notes)

---

### Task 1: Admin dashboard foundation

**Files:**
- Modify: `package.json` (add `pdfkit`, `@types/pdfkit`)
- Modify: `.gitignore`
- Create: `app/api/admin/logout/route.ts`
- Create: `components/admin/staff-sign-out-button.tsx`
- Create: `app/admin/layout.tsx`
- Create: `app/admin/page.tsx`

- [ ] **Step 1: Install dependencies**

```bash
npm install pdfkit
npm install -D @types/pdfkit
```

- [ ] **Step 2: Ignore local invoice/receipt storage**

Add to `.gitignore`:

```
storage/
```

- [ ] **Step 3: Write the staff logout route**

```typescript
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentStaff } from "@/lib/dal/auth";
import { clearStaffSessionCookie } from "@/lib/auth/session";

export async function POST() {
  const staff = await getCurrentStaff();
  if (staff?.id) {
    await prisma.staff.update({
      where: { id: staff.id },
      data: { tokenVersion: { increment: 1 } },
    });
  }
  await clearStaffSessionCookie();
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 4: Write the staff sign-out button**

```tsx
"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function StaffSignOutButton() {
  const router = useRouter();

  async function handleClick() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <Button type="button" variant="ghost" size="sm" onClick={handleClick}>
      Sign out
    </Button>
  );
}
```

- [ ] **Step 5: Write the admin dashboard layout**

```tsx
import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentStaff } from "@/lib/dal/auth";
import { StaffSignOutButton } from "@/components/admin/staff-sign-out-button";

const TABS = [
  { href: "/admin/sales", label: "Sales" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/invoices", label: "Invoices" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/quotes", label: "Quotes" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-sm text-jnl-muted">Admin</p>
          <h1 className="text-xl font-semibold">
            {staff.name} · <span className="capitalize">{staff.role}</span>
          </h1>
        </div>
        <StaffSignOutButton />
      </div>
      <nav className="flex flex-wrap gap-2 border-b border-jnl-line pb-4">
        {TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className="rounded-md px-3 py-1.5 text-sm font-medium text-jnl-muted hover:bg-jnl-accent hover:text-white"
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <div className="mt-6">{children}</div>
    </div>
  );
}
```

- [ ] **Step 6: Write the index redirect**

```tsx
import { redirect } from "next/navigation";

export default function AdminIndexPage() {
  redirect("/admin/sales");
}
```

- [ ] **Step 7: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json .gitignore app/api/admin/logout components/admin/staff-sign-out-button.tsx app/admin/layout.tsx app/admin/page.tsx
git commit -m "Add admin dashboard shell, nav, and staff sign-out"
```

---

### Task 2: Sales DAL — ranges, KPIs, breakdowns, series

**Files:**
- Create: `lib/dal/admin-sales.ts`
- Test: `lib/dal/admin-sales.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { makeOrder, markOrderPaid } from "../orders/create";
import { resolveSalesRange, getSalesData } from "./admin-sales";

describe("resolveSalesRange", () => {
  it("defaults to all-time when no range or dates are given", () => {
    const range = resolveSalesRange({});
    expect(range.key).toBe("all");
    expect(range.from).toBeNull();
  });

  it("resolves a named range to a from/to window", () => {
    const range = resolveSalesRange({ range: "30d" });
    expect(range.key).toBe("30d");
    expect(range.from).not.toBeNull();
    expect(range.to.getTime()).toBeGreaterThan(range.from!.getTime());
  });

  it("resolves a custom from/to pair, swapping if reversed", () => {
    const range = resolveSalesRange({ from: "2026-02-01", to: "2026-01-01" });
    expect(range.key).toBe("custom");
    expect(range.from!.getTime()).toBeLessThan(range.to.getTime());
  });
});

describe("getSalesData", () => {
  let userId: string;
  let productId: string;
  let orderId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Sales DAL Customer",
        email: `sales-dal-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const product = await prisma.product.create({
      data: {
        sku: `SALES-DAL-TEST-${Date.now()}`,
        name: "Sales DAL Test Product",
        category: "Test",
        priceCents: 4000,
        stock: 20,
        active: true,
      },
    });
    productId = product.id;

    const order = await makeOrder({
      userId,
      method: "card",
      contact: { name: "Sales DAL Customer", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [
          {
            id: productId,
            name: "Sales DAL Test Product",
            sku: "SALES-DAL-TEST",
            unitCents: 4000,
            qty: 3,
            weightKg: 1,
            category: "Test",
          },
        ],
        subtotalCents: 12000,
        shippingCents: 1000,
        shippingMethod: "standard",
        shippingLabel: "Standard",
        taxCents: 1300,
        taxLabel: "HST",
        taxRate: 13,
        totalCents: 14300,
        currency: "cad",
      },
      idempotencyKey: `sales-dal-test-${Date.now()}`,
    });
    orderId = order.id;
    await markOrderPaid(orderId);
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { orderId } });
    await prisma.orderEvent.deleteMany({ where: { orderId } });
    await prisma.orderLine.deleteMany({ where: { orderId } });
    await prisma.order.delete({ where: { id: orderId } });
    await prisma.product.delete({ where: { id: productId } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("computes KPIs over all time including the seeded order", async () => {
    const data = await getSalesData({});
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    expect(data.kpis.orders).toBeGreaterThanOrEqual(1);
    expect(data.kpis.revenueCents).toBeGreaterThanOrEqual(order!.totalCents);
    expect(data.kpis.paidCents).toBeGreaterThanOrEqual(order!.totalCents);
    expect(data.kpis.units).toBeGreaterThanOrEqual(3);
  });

  it("breaks down orders by payment status and method", async () => {
    const data = await getSalesData({});
    expect(data.byPaymentStatus.paid).toBeGreaterThanOrEqual(1);
    expect(data.byMethod.card).toBeGreaterThanOrEqual(1);
  });

  it("includes the order in the per-line CSV rows with the invoice-free shape", async () => {
    const data = await getSalesData({});
    const rows = data.csvRows.filter((r) => r.orderId === orderId);
    expect(rows).toHaveLength(1);
    expect(rows[0].product).toBe("Sales DAL Test Product");
    expect(rows[0].qty).toBe(3);
    expect(rows[0].paid).toBe(true);
  });

  it("excludes the order from a range before it was created", async () => {
    const data = await getSalesData({ from: "2020-01-01", to: "2020-01-02" });
    expect(data.csvRows.some((r) => r.orderId === orderId)).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose up -d --wait && npx vitest run lib/dal/admin-sales.test.ts`
Expected: FAIL — `admin-sales.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/dal/admin-sales.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/dal/admin-sales.ts lib/dal/admin-sales.test.ts
git commit -m "Add admin sales DAL: ranges, KPIs, breakdowns, series, CSV rows"
```

---

### Task 3: Sales API routes

**Files:**
- Create: `app/api/admin/sales/route.ts`
- Create: `app/api/admin/sales/csv/route.ts`

- [ ] **Step 1: Write `app/api/admin/sales/route.ts`**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { getSalesData } from "@/lib/dal/admin-sales";

export async function GET(request: NextRequest) {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const params = request.nextUrl.searchParams;
  const data = await getSalesData({
    range: params.get("range") ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
  });

  const { csvRows: _csvRows, ...json } = data;
  return NextResponse.json(json);
}
```

- [ ] **Step 2: Write `app/api/admin/sales/csv/route.ts`**

The spec says viewing Sales or downloading its CSV is **not** audit-logged, matching legacy — unlike the Orders CSV export, this route makes no `logAudit` call.

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { getSalesData } from "@/lib/dal/admin-sales";

function cell(value: unknown): string {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

export async function GET(request: NextRequest) {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const params = request.nextUrl.searchParams;
  const data = await getSalesData({
    range: params.get("range") ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
  });

  const head = [
    "Order ID",
    "Date",
    "Customer",
    "Email",
    "Phone",
    "Method",
    "Paid",
    "Status",
    "Product",
    "Qty",
    "Unit price",
    "Line total",
    "Order total",
  ];
  const rows = data.csvRows.map((r) => [
    r.number,
    r.date.toISOString().slice(0, 10),
    r.customerName,
    r.email,
    r.phone,
    r.method,
    r.paid ? "yes" : "no",
    r.paymentStatus,
    r.product,
    r.qty,
    r.unitCents === "" ? "" : dollars(r.unitCents),
    r.lineCents === "" ? "" : dollars(r.lineCents),
    dollars(r.totalCents),
  ]);

  const lines: (string | number)[][] = [head, ...rows, [], ["SUMMARY", "", data.range.label]];
  lines.push(["Orders", data.kpis.orders]);
  lines.push(["Units sold", data.kpis.units]);
  lines.push(["Gross revenue", dollars(data.kpis.revenueCents)]);
  lines.push(["Paid", dollars(data.kpis.paidCents)]);
  lines.push(["Outstanding (amount left)", dollars(data.kpis.outstandingCents)]);
  lines.push(["Average order value", dollars(data.kpis.avgOrderCents)]);
  lines.push(["Products in stock (units)", data.kpis.stockUnits]);
  lines.push(["Stock value", dollars(data.kpis.stockValueCents)]);
  for (const [status, count] of Object.entries(data.byPaymentStatus)) {
    lines.push([`Orders: ${status}`, count]);
  }

  const csv = lines.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
  const fname = `sales-report_${data.range.key}_${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fname}"`,
    },
  });
}
```

- [ ] **Step 3: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 4: Commit**

```bash
git add app/api/admin/sales
git commit -m "Add admin sales JSON and CSV export routes"
```

---

### Task 4: Sales page

**Files:**
- Create: `app/admin/sales/page.tsx`
- Create: `components/admin/sales-range-picker.tsx`

- [ ] **Step 1: Write `components/admin/sales-range-picker.tsx`**

```tsx
"use client";

import { useRouter, useSearchParams } from "next/navigation";

const CHIPS = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
  { key: "180d", label: "180 days" },
  { key: "365d", label: "365 days" },
  { key: "all", label: "All time" },
];

export function SalesRangePicker({ activeRange }: { activeRange: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function setRange(key: string) {
    const params = new URLSearchParams(searchParams);
    params.delete("from");
    params.delete("to");
    if (key === "all") {
      params.delete("range");
    } else {
      params.set("range", key);
    }
    router.push(`/admin/sales?${params.toString()}`);
  }

  return (
    <div className="flex flex-wrap gap-2">
      {CHIPS.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={() => setRange(chip.key)}
          className={`rounded-full px-3 py-1 text-sm ${
            activeRange === chip.key
              ? "bg-jnl-accent text-white"
              : "border border-jnl-line text-jnl-muted hover:text-jnl-navy"
          }`}
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: Write `app/admin/sales/page.tsx`**

```tsx
import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/dal/auth";
import { getSalesData } from "@/lib/dal/admin-sales";
import { SalesRangePicker } from "@/components/admin/sales-range-picker";

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export default async function AdminSalesPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");

  const params = await searchParams;
  const data = await getSalesData(params);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <SalesRangePicker activeRange={data.range.key} />
        <a
          href={`/api/admin/sales/csv?${params.range ? `range=${params.range}` : ""}`}
          className="text-sm font-medium text-jnl-accent"
        >
          Export CSV
        </a>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ["Orders", data.kpis.orders],
          ["Gross revenue", money(data.kpis.revenueCents)],
          ["Collected", money(data.kpis.paidCents)],
          ["Outstanding", money(data.kpis.outstandingCents)],
          ["Units sold", data.kpis.units],
          ["Average order", money(data.kpis.avgOrderCents)],
          ["Distinct customers", data.kpis.distinctCustomers],
          ["Units in stock", data.kpis.stockUnits],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-lg border border-jnl-line p-4">
            <p className="text-xs text-jnl-muted">{label}</p>
            <p className="mt-1 text-lg font-semibold">{value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-jnl-line p-4">
        <h3 className="font-semibold">Revenue over time</h3>
        <div className="mt-4 flex h-40 items-end gap-1 overflow-x-auto">
          {(() => {
            const max = Math.max(1, ...data.series.map((p) => p.revenueCents));
            return data.series.map((point) => (
              <div key={point.label} className="flex min-w-[8px] flex-1 flex-col items-center gap-1">
                <div
                  title={`${point.label}: ${money(point.revenueCents)} (${point.orders} orders)`}
                  className="w-full rounded-t bg-jnl-accent"
                  style={{ height: `${Math.max(2, (point.revenueCents / max) * 100)}%` }}
                />
              </div>
            ));
          })()}
        </div>
        <div className="mt-2 flex justify-between text-xs text-jnl-muted">
          <span>{data.series[0]?.label}</span>
          <span>{data.series[data.series.length - 1]?.label}</span>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-lg border border-jnl-line p-4">
          <h3 className="font-semibold">By payment status</h3>
          {Object.entries(data.byPaymentStatus).map(([status, count]) => (
            <div key={status} className="flex justify-between py-1 text-sm">
              <span className="capitalize">{status.replace(/_/g, " ")}</span>
              <span>{count}</span>
            </div>
          ))}
        </div>
        <div className="rounded-lg border border-jnl-line p-4">
          <h3 className="font-semibold">By method</h3>
          {Object.entries(data.byMethod).map(([method, count]) => (
            <div key={method} className="flex justify-between py-1 text-sm">
              <span className="capitalize">{method}</span>
              <span>{count}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-jnl-line p-4">
        <h3 className="font-semibold">Products</h3>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-jnl-muted">
                <th className="p-2">Product</th>
                <th className="p-2">Sold</th>
                <th className="p-2">Revenue</th>
                <th className="p-2">Stock</th>
                <th className="p-2">Stock value</th>
              </tr>
            </thead>
            <tbody>
              {data.products.map((p) => (
                <tr key={p.id} className="border-t border-jnl-line">
                  <td className="p-2">{p.name}</td>
                  <td className="p-2">{p.qty}</td>
                  <td className="p-2">{money(p.revenueCents)}</td>
                  <td className="p-2">{p.stock}</td>
                  <td className="p-2">{money(p.stockValueCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-lg border border-jnl-line p-4">
        <h3 className="font-semibold">Latest orders</h3>
        {data.recent.map((o) => (
          <div key={o.id} className="flex justify-between border-t border-jnl-line py-2 text-sm first:border-0">
            <span>{o.number}</span>
            <span>{o.customerName}</span>
            <span>{money(o.totalCents)}</span>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-jnl-line p-4">
        <h3 className="font-semibold">Page views</h3>
        <div className="mt-2 max-h-64 overflow-y-auto">
          {data.pageViews.map((v) => (
            <div key={v.path} className="flex justify-between py-1 text-sm">
              <span className="font-mono">{v.path}</span>
              <span>{v.hits}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify**

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all three succeed with no errors.

- [ ] **Step 4: Commit**

```bash
git add components/admin/sales-range-picker.tsx app/admin/sales/page.tsx
git commit -m "Add admin Sales page"
```

---

### Task 5: Products DAL — the merge-not-replace fix

**Files:**
- Create: `lib/dal/admin-products.ts`
- Test: `lib/dal/admin-products.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it, afterEach } from "vitest";
import { prisma } from "../prisma";
import { listAdminProducts, upsertAdminProduct, deleteAdminProduct } from "./admin-products";

describe("admin products DAL", () => {
  let createdId: string | null = null;

  afterEach(async () => {
    if (createdId) {
      await prisma.product.deleteMany({ where: { id: createdId } });
      createdId = null;
    }
  });

  it("creates a product with every field", async () => {
    const product = await upsertAdminProduct({
      sku: `ADMIN-PROD-TEST-${Date.now()}`,
      name: "Admin Product Test",
      category: "Test",
      priceCents: 1999,
      icon: "wrench",
      description: "A test product",
      stock: 5,
      weightKg: 2.5,
      active: true,
      image: "",
    });
    createdId = product.id;
    expect(product.name).toBe("Admin Product Test");
    expect(product.weightKg).toBe(2.5);
  });

  it("lists every product, including inactive ones", async () => {
    const product = await upsertAdminProduct({
      sku: `ADMIN-PROD-INACTIVE-${Date.now()}`,
      name: "Inactive Admin Product",
      category: "Test",
      priceCents: 500,
      icon: "box",
      description: "",
      stock: 0,
      weightKg: 1,
      active: false,
      image: "",
    });
    createdId = product.id;
    const products = await listAdminProducts();
    expect(products.map((p) => p.id)).toContain(product.id);
  });

  it("does not reset sku, weightKg, or active when editing with a partial payload", async () => {
    const created = await upsertAdminProduct({
      sku: `ADMIN-PROD-PARTIAL-${Date.now()}`,
      name: "Partial Edit Test",
      category: "Test",
      priceCents: 1000,
      icon: "box",
      description: "",
      stock: 10,
      weightKg: 3.2,
      active: true,
      image: "",
    });
    createdId = created.id;

    // Simulate an edit form that only ever submits name/price/category/icon/
    // description/stock/image -- the exact data-loss bug being fixed.
    const edited = await upsertAdminProduct({
      id: created.id,
      name: "Partial Edit Test (renamed)",
      category: "Test",
      priceCents: 1200,
      icon: "box",
      description: "Updated",
      stock: 8,
      image: "",
    });

    expect(edited.sku).toBe(created.sku);
    expect(edited.weightKg).toBe(3.2);
    expect(edited.active).toBe(true);
    expect(edited.name).toBe("Partial Edit Test (renamed)");
    expect(edited.priceCents).toBe(1200);
  });

  it("deletes a product", async () => {
    const product = await upsertAdminProduct({
      sku: `ADMIN-PROD-DELETE-${Date.now()}`,
      name: "Delete Test",
      category: "Test",
      priceCents: 100,
      icon: "box",
      description: "",
      stock: 1,
      weightKg: 1,
      active: true,
      image: "",
    });
    await deleteAdminProduct(product.id);
    const products = await listAdminProducts();
    expect(products.map((p) => p.id)).not.toContain(product.id);
    createdId = null;
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/dal/admin-products.test.ts`
Expected: FAIL — `admin-products.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
import { prisma } from "../prisma";

export async function listAdminProducts() {
  return prisma.product.findMany({ orderBy: { createdAt: "asc" } });
}

export async function getAdminProduct(id: string) {
  return prisma.product.findUnique({ where: { id } });
}

export type AdminProductInput = {
  id?: string;
  sku?: string;
  name?: string;
  category?: string;
  priceCents?: number;
  icon?: string;
  description?: string;
  stock?: number;
  weightKg?: number;
  active?: boolean;
  image?: string;
};

// Only the fields actually present in `input` are written. This is the fix
// for legacy's data-loss bug: its full-record replace reset sku/weightKg/
// active to defaults on every edit because its edit form never submitted
// them. Here, omitting a field always means "leave it alone."
export async function upsertAdminProduct(input: AdminProductInput) {
  const data: Record<string, unknown> = {};
  if (input.sku !== undefined) data.sku = input.sku.toUpperCase();
  if (input.name !== undefined) data.name = input.name;
  if (input.category !== undefined) data.category = input.category || "General";
  if (input.priceCents !== undefined) data.priceCents = input.priceCents;
  if (input.icon !== undefined) data.icon = input.icon || "package";
  if (input.description !== undefined) data.description = input.description;
  if (input.stock !== undefined) data.stock = Math.max(0, Math.floor(input.stock));
  if (input.weightKg !== undefined) data.weightKg = Math.max(0, input.weightKg);
  if (input.active !== undefined) data.active = input.active;
  if (input.image !== undefined) data.image = input.image;

  if (input.id) {
    return prisma.product.update({ where: { id: input.id }, data });
  }

  return prisma.product.create({
    data: {
      sku: data.sku as string,
      name: (data.name as string) ?? "",
      category: (data.category as string) ?? "General",
      priceCents: (data.priceCents as number) ?? 0,
      icon: (data.icon as string) ?? "package",
      description: (data.description as string) ?? "",
      stock: (data.stock as number) ?? 0,
      weightKg: (data.weightKg as number) ?? 1,
      active: data.active === undefined ? true : (data.active as boolean),
      image: (data.image as string) ?? "",
    },
  });
}

export async function deleteAdminProduct(id: string): Promise<void> {
  await prisma.product.delete({ where: { id } });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/dal/admin-products.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/dal/admin-products.ts lib/dal/admin-products.test.ts
git commit -m "Add admin products DAL, fixing the edit-resets-fields data-loss bug"
```

---

### Task 6: Products validation and API routes

**Files:**
- Create: `lib/validations/admin-products.ts`
- Create: `app/api/admin/products/route.ts`
- Create: `app/api/admin/products/[id]/route.ts`

- [ ] **Step 1: Write the validation schema**

```typescript
import { z } from "zod";

export const PRODUCT_ICONS = [
  "package",
  "wrench",
  "hard-hat",
  "plug",
  "box",
  "bolt",
  "shield",
  "cog",
  "building",
  "ruler",
  "screw",
  "processor",
] as const;

export const productUpsertSchema = z.object({
  sku: z.string().trim().max(40).optional(),
  name: z.string().trim().min(1).max(150).optional(),
  category: z.string().trim().max(60).optional(),
  priceCents: z.coerce.number().int().min(0).optional(),
  icon: z.enum(PRODUCT_ICONS).optional(),
  description: z.string().trim().max(500).optional(),
  stock: z.coerce.number().int().min(0).optional(),
  weightKg: z.coerce.number().min(0).optional(),
  active: z.boolean().optional(),
  image: z.string().max(2_000_000).optional(),
});
```

- [ ] **Step 2: Write `app/api/admin/products/route.ts`**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { listAdminProducts, upsertAdminProduct } from "@/lib/dal/admin-products";
import { productUpsertSchema } from "@/lib/validations/admin-products";
import { logAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  const products = await listAdminProducts();
  return NextResponse.json({ products });
}

export async function POST(request: NextRequest) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const body = await request.json().catch(() => null);
  const parsed = productUpsertSchema.safeParse(body);
  if (!parsed.success || !parsed.data.name || parsed.data.priceCents === undefined) {
    return NextResponse.json({ error: "Name and a valid price are required" }, { status: 422 });
  }
  if (!parsed.data.sku) {
    return NextResponse.json({ error: "SKU is required" }, { status: 422 });
  }

  const product = await upsertAdminProduct(parsed.data);
  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "products.saved",
    target: "product",
    targetId: product.id,
  });
  return NextResponse.json({ product });
}
```

- [ ] **Step 3: Write `app/api/admin/products/[id]/route.ts`**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { upsertAdminProduct, deleteAdminProduct, getAdminProduct } from "@/lib/dal/admin-products";
import { productUpsertSchema } from "@/lib/validations/admin-products";
import { logAudit } from "@/lib/audit";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const existing = await getAdminProduct(id);
  if (!existing) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = productUpsertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid product update" }, { status: 422 });
  }

  const product = await upsertAdminProduct({ ...parsed.data, id });
  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "products.saved",
    target: "product",
    targetId: product.id,
  });
  return NextResponse.json({ product });
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const existing = await getAdminProduct(id);
  if (!existing) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  await deleteAdminProduct(id);
  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "products.deleted",
    target: "product",
    targetId: id,
  });
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 4: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 5: Commit**

```bash
git add lib/validations/admin-products.ts app/api/admin/products
git commit -m "Add admin products API routes"
```

---

### Task 7: Products page

**Files:**
- Create: `components/admin/product-form.tsx`
- Create: `app/admin/products/page.tsx`

- [ ] **Step 1: Write `components/admin/product-form.tsx`**

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PRODUCT_ICONS } from "@/lib/validations/admin-products";

export type AdminProduct = {
  id: string;
  sku: string;
  name: string;
  category: string;
  priceCents: number;
  icon: string;
  description: string;
  stock: number;
  weightKg: number;
  active: boolean;
  image: string;
};

const MAX_DIMENSION = 800;

function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function ProductForm({
  product,
  onSaved,
  onCancel,
}: {
  product: AdminProduct | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const [sku, setSku] = useState(product?.sku ?? "");
  const [name, setName] = useState(product?.name ?? "");
  const [category, setCategory] = useState(product?.category ?? "");
  const [priceCents, setPriceCents] = useState(product ? product.priceCents / 100 : 0);
  const [icon, setIcon] = useState(product?.icon ?? "package");
  const [description, setDescription] = useState(product?.description ?? "");
  const [stock, setStock] = useState(product?.stock ?? 0);
  const [weightKg, setWeightKg] = useState(product?.weightKg ?? 1);
  const [active, setActive] = useState(product?.active ?? true);
  const [image, setImage] = useState(product?.image ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const dataUrl = await resizeImageToDataUrl(file);
    if (dataUrl.length > 2_000_000) {
      setError("Image is too large even after resizing. Try a smaller source image.");
      return;
    }
    setImage(dataUrl);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);

    const payload = {
      sku,
      name,
      category,
      priceCents: Math.round(priceCents * 100),
      icon,
      description,
      stock,
      weightKg,
      active,
      image,
    };

    const res = await fetch(product ? `/api/admin/products/${product.id}` : "/api/admin/products", {
      method: product ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not save this product");
      return;
    }
    router.refresh();
    onSaved();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-jnl-line p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          SKU
          <input
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            required
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Category
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="General"
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Price ($)
          <input
            type="number"
            min={0}
            step="0.01"
            value={priceCents}
            onChange={(e) => setPriceCents(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Stock
          <input
            type="number"
            min={0}
            value={stock}
            onChange={(e) => setStock(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Weight (kg)
          <input
            type="number"
            min={0}
            step="0.1"
            value={weightKg}
            onChange={(e) => setWeightKg(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Icon
          <select
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          >
            {PRODUCT_ICONS.map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Active (visible in the shop)
        </label>
      </div>
      <label className="block text-sm">
        Description
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={3}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>
      <label className="block text-sm">
        Image
        <input type="file" accept="image/*" onChange={handleImageChange} className="mt-1 block" />
      </label>
      {image && <img src={image} alt="Preview" className="h-24 w-24 rounded-md object-cover" />}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Saving..." : "Save product"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
```

- [ ] **Step 2: Write `app/admin/products/page.tsx`**

```tsx
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ProductForm, type AdminProduct } from "@/components/admin/product-form";

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [showForm, setShowForm] = useState(false);

  async function load() {
    const res = await fetch("/api/admin/products");
    const data = await res.json();
    setProducts(data.products ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleDelete(id: string) {
    await fetch(`/api/admin/products/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between">
        <h2 className="text-lg font-semibold">Products</h2>
        <Button
          type="button"
          onClick={() => {
            setEditing(null);
            setShowForm(true);
          }}
        >
          New product
        </Button>
      </div>

      {showForm && (
        <ProductForm
          product={editing}
          onSaved={() => {
            setShowForm(false);
            load();
          }}
          onCancel={() => setShowForm(false)}
        />
      )}

      <div className="overflow-x-auto rounded-lg border border-jnl-line">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-jnl-line text-left text-jnl-muted">
              <th className="p-3">Name</th>
              <th className="p-3">SKU</th>
              <th className="p-3">Price</th>
              <th className="p-3">Stock</th>
              <th className="p-3">Active</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-b border-jnl-line last:border-0">
                <td className="p-3">{p.name}</td>
                <td className="p-3 font-mono">{p.sku}</td>
                <td className="p-3">${(p.priceCents / 100).toFixed(2)}</td>
                <td className="p-3">{p.stock}</td>
                <td className="p-3">{p.active ? "Yes" : "No"}</td>
                <td className="p-3">
                  <button
                    type="button"
                    className="mr-3 text-jnl-accent"
                    onClick={() => {
                      setEditing(p);
                      setShowForm(true);
                    }}
                  >
                    Edit
                  </button>
                  <button type="button" className="text-destructive" onClick={() => handleDelete(p.id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify**

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all three succeed with no errors.

- [ ] **Step 4: Commit**

```bash
git add components/admin/product-form.tsx app/admin/products/page.tsx
git commit -m "Add admin Products page with the restored edit flow"
```

---

### Task 8: Quotes DAL — the status-update fix

**Files:**
- Create: `lib/dal/admin-quotes.ts`
- Test: `lib/dal/admin-quotes.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it, afterEach } from "vitest";
import { prisma } from "../prisma";
import { listAdminQuotes, updateQuoteStatus, QUOTE_STATUSES } from "./admin-quotes";

describe("admin quotes DAL", () => {
  let createdId: string | null = null;

  afterEach(async () => {
    if (createdId) {
      await prisma.quote.deleteMany({ where: { id: createdId } });
      createdId = null;
    }
  });

  it("lists quotes newest first", async () => {
    const quote = await prisma.quote.create({
      data: { name: "Quote DAL Test", details: "Need a quote" },
    });
    createdId = quote.id;
    const quotes = await listAdminQuotes();
    expect(quotes[0].id).toBe(quote.id);
  });

  it("exposes the exact 4-value status enum", () => {
    expect(QUOTE_STATUSES).toEqual(["new", "contacted", "won", "closed"]);
  });

  it("updates a quote's status -- the fix for a route that never existed", async () => {
    const quote = await prisma.quote.create({
      data: { name: "Quote Status Test", details: "Need a quote", status: "new" },
    });
    createdId = quote.id;

    const updated = await updateQuoteStatus(quote.id, "contacted");
    expect(updated?.status).toBe("contacted");

    const fresh = await prisma.quote.findUnique({ where: { id: quote.id } });
    expect(fresh?.status).toBe("contacted");
  });

  it("returns null for an unknown quote id", async () => {
    const updated = await updateQuoteStatus("does-not-exist", "won");
    expect(updated).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/dal/admin-quotes.test.ts`
Expected: FAIL — `admin-quotes.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
import { prisma } from "../prisma";

export const QUOTE_STATUSES = ["new", "contacted", "won", "closed"] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

export async function listAdminQuotes() {
  return prisma.quote.findMany({ orderBy: { createdAt: "desc" } });
}

export async function updateQuoteStatus(id: string, status: QuoteStatus) {
  const existing = await prisma.quote.findUnique({ where: { id } });
  if (!existing) return null;
  return prisma.quote.update({ where: { id }, data: { status } });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/dal/admin-quotes.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/dal/admin-quotes.ts lib/dal/admin-quotes.test.ts
git commit -m "Add admin quotes DAL with a real status-update function"
```

---

### Task 9: Quotes API routes and page

**Files:**
- Create: `app/api/admin/quotes/route.ts`
- Create: `app/api/admin/quotes/[id]/route.ts`
- Create: `components/admin/quote-status-select.tsx`
- Create: `app/admin/quotes/page.tsx`

- [ ] **Step 1: Write `app/api/admin/quotes/route.ts`**

```typescript
import { NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { listAdminQuotes } from "@/lib/dal/admin-quotes";

export async function GET() {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  const quotes = await listAdminQuotes();
  return NextResponse.json({ quotes });
}
```

- [ ] **Step 2: Write `app/api/admin/quotes/[id]/route.ts`**

This is the previously-missing route — legacy's status dropdown called `PATCH /api/admin/quotes/:id` and it 404'd every time.

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { updateQuoteStatus, QUOTE_STATUSES } from "@/lib/dal/admin-quotes";
import { logAudit } from "@/lib/audit";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const body = await request.json().catch(() => null);
  const status = body?.status;
  if (!QUOTE_STATUSES.includes(status)) {
    return NextResponse.json({ error: "Unknown quote status" }, { status: 422 });
  }

  const { id } = await params;
  const quote = await updateQuoteStatus(id, status);
  if (!quote) {
    return NextResponse.json({ error: "Quote not found" }, { status: 404 });
  }

  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "quote.status_changed",
    target: "quote",
    targetId: quote.id,
    meta: { status },
  });

  return NextResponse.json({ quote });
}
```

- [ ] **Step 3: Write `components/admin/quote-status-select.tsx`**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const STATUSES = ["new", "contacted", "won", "closed"] as const;

export function QuoteStatusSelect({ quoteId, status }: { quoteId: string; status: string }) {
  const router = useRouter();
  const [value, setValue] = useState(status);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value;
    setValue(next);
    setError(null);
    const res = await fetch(`/api/admin/quotes/${quoteId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (!res.ok) {
      setValue(status);
      setError("Could not update status");
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <select
        value={value}
        onChange={handleChange}
        className="rounded-md border border-jnl-line px-2 py-1 text-sm capitalize"
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
```

- [ ] **Step 4: Write `app/admin/quotes/page.tsx`**

```tsx
import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/dal/auth";
import { listAdminQuotes } from "@/lib/dal/admin-quotes";
import { QuoteStatusSelect } from "@/components/admin/quote-status-select";

export default async function AdminQuotesPage() {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");

  const quotes = await listAdminQuotes();

  if (quotes.length === 0) {
    return (
      <div className="rounded-lg border border-jnl-line p-12 text-center">
        <p className="text-lg font-semibold">No quote requests yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {quotes.map((quote) => (
        <div key={quote.id} className="rounded-lg border border-jnl-line p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-semibold">{quote.name}</p>
              <p className="text-sm text-jnl-muted">
                {quote.email} {quote.phone ? `· ${quote.phone}` : ""}
              </p>
              <p className="text-sm text-jnl-muted">
                {quote.service || "General inquiry"} {quote.province ? `· ${quote.province}` : ""}{" "}
                {quote.timeline ? `· ${quote.timeline}` : ""}
              </p>
            </div>
            <QuoteStatusSelect quoteId={quote.id} status={quote.status} />
          </div>
          <p className="mt-3 text-sm">{quote.details}</p>
          <a
            href={`mailto:${quote.email}?subject=${encodeURIComponent(
              `Re: your quote request`
            )}`}
            className="mt-2 inline-block text-sm font-medium text-jnl-accent"
          >
            Reply with a quotation
          </a>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 5: Verify**

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all three succeed with no errors.

- [ ] **Step 6: Commit**

```bash
git add app/api/admin/quotes components/admin/quote-status-select.tsx app/admin/quotes/page.tsx
git commit -m "Add admin Quotes page with the working status-update route"
```

---

### Task 10: Orders DAL — list, detail, CSV rows

**Files:**
- Create: `lib/dal/admin-orders.ts`
- Test: `lib/dal/admin-orders.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { makeOrder } from "../orders/create";
import { listAdminOrders, getAdminOrderDetail, getAdminOrderCsvRows } from "./admin-orders";

describe("admin orders DAL", () => {
  let userId: string;
  let productId: string;
  let orderId: string;
  let invoiceId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Admin Orders Customer",
        email: `admin-orders-dal-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const product = await prisma.product.create({
      data: {
        sku: `ADMIN-ORDERS-DAL-${Date.now()}`,
        name: "Admin Orders DAL Product",
        category: "Test",
        priceCents: 3000,
        stock: 10,
        active: true,
      },
    });
    productId = product.id;

    const order = await makeOrder({
      userId,
      method: "card",
      contact: { name: "Jane", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [
          {
            id: productId,
            name: "Admin Orders DAL Product",
            sku: "ADMIN-ORDERS-DAL",
            unitCents: 3000,
            qty: 1,
            weightKg: 1,
            category: "Test",
          },
        ],
        subtotalCents: 3000,
        shippingCents: 0,
        shippingMethod: "standard",
        shippingLabel: "",
        taxCents: 0,
        taxLabel: "",
        taxRate: 0,
        totalCents: 3000,
        currency: "cad",
      },
      idempotencyKey: `admin-orders-dal-${Date.now()}`,
    });
    orderId = order.id;

    const invoice = await prisma.invoice.create({
      data: {
        number: `JNL-INV-DALTEST-${Date.now()}`,
        orderId,
        orderNumber: order.number,
        subtotalCents: 3000,
        totalCents: 3000,
        snapshot: {},
        file: "dal-test.pdf",
      },
    });
    invoiceId = invoice.id;
    await prisma.order.update({ where: { id: orderId }, data: { invoiceId } });
  });

  afterAll(async () => {
    await prisma.invoice.delete({ where: { id: invoiceId } });
    await prisma.orderEvent.deleteMany({ where: { orderId } });
    await prisma.orderLine.deleteMany({ where: { orderId } });
    await prisma.order.delete({ where: { id: orderId } });
    await prisma.product.delete({ where: { id: productId } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("lists orders matching a free-text search term", async () => {
    const result = await listAdminOrders({ q: "jane@example.com" });
    expect(result.orders.map((o) => o.id)).toContain(orderId);
  });

  it("filters by payment status", async () => {
    const result = await listAdminOrders({ paymentStatus: "requires_payment" });
    expect(result.orders.map((o) => o.id)).toContain(orderId);
    const otherStatus = await listAdminOrders({ paymentStatus: "paid" });
    expect(otherStatus.orders.map((o) => o.id)).not.toContain(orderId);
  });

  it("returns full order detail including the linked invoice", async () => {
    const detail = await getAdminOrderDetail(orderId);
    expect(detail?.lines).toHaveLength(1);
    expect(detail?.invoice?.id).toBe(invoiceId);
  });

  it("returns null detail for an unknown order", async () => {
    const detail = await getAdminOrderDetail("does-not-exist");
    expect(detail).toBeNull();
  });

  it("looks up the real invoice number for the CSV export (the fix)", async () => {
    const rows = await getAdminOrderCsvRows({ q: orderId });
    const row = rows.find((r) => r.id === orderId);
    const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
    expect(row?.invoiceNumber).toBe(invoice?.number);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/dal/admin-orders.test.ts`
Expected: FAIL — `admin-orders.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/dal/admin-orders.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/dal/admin-orders.ts lib/dal/admin-orders.test.ts
git commit -m "Add admin orders DAL, fixing the blank-invoice-number CSV bug"
```

---

### Task 11: Orders list/detail/CSV API routes

**Files:**
- Create: `app/api/admin/orders/route.ts`
- Create: `app/api/admin/orders/csv/route.ts`
- Create: `app/api/admin/orders/[id]/route.ts`

- [ ] **Step 1: Write `app/api/admin/orders/route.ts`**

```typescript
import { NextRequest, NextResponse } from "next/server";
import type { PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { listAdminOrders } from "@/lib/dal/admin-orders";

export async function GET(request: NextRequest) {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const params = request.nextUrl.searchParams;
  const result = await listAdminOrders({
    q: params.get("q") ?? undefined,
    paymentStatus: (params.get("paymentStatus") as PaymentStatus) ?? undefined,
    fulfillmentStatus: (params.get("fulfillmentStatus") as FulfillmentStatus) ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
    limit: params.get("limit") ? Number(params.get("limit")) : undefined,
    offset: params.get("offset") ? Number(params.get("offset")) : undefined,
  });
  return NextResponse.json(result);
}
```

- [ ] **Step 2: Write `app/api/admin/orders/csv/route.ts`**

```typescript
import { NextRequest, NextResponse } from "next/server";
import type { PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { getAdminOrderCsvRows } from "@/lib/dal/admin-orders";
import { logAudit } from "@/lib/audit";

function cell(value: unknown): string {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function dollars(cents: number): string {
  return (cents / 100).toFixed(2);
}

export async function GET(request: NextRequest) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const params = request.nextUrl.searchParams;
  const rows = await getAdminOrderCsvRows({
    q: params.get("q") ?? undefined,
    paymentStatus: (params.get("paymentStatus") as PaymentStatus) ?? undefined,
    fulfillmentStatus: (params.get("fulfillmentStatus") as FulfillmentStatus) ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
  });

  const head = [
    "Order number",
    "Date",
    "Customer",
    "Email",
    "Phone",
    "Payment status",
    "Fulfillment status",
    "Subtotal",
    "Discount",
    "Shipping",
    "Tax",
    "Total",
    "Currency",
    "Refunded",
    "Payment intent",
    "Invoice",
  ];
  const lines = [
    head,
    ...rows.map((r) => [
      r.number,
      r.createdAt.toISOString().slice(0, 10),
      r.customerName,
      r.customerEmail,
      r.customerPhone,
      r.paymentStatus,
      r.fulfillmentStatus,
      dollars(r.subtotalCents),
      dollars(r.discountCents),
      dollars(r.shippingCents),
      dollars(r.taxCents),
      dollars(r.totalCents),
      r.currency.toUpperCase(),
      dollars(r.refundedCents),
      r.paymentIntentId,
      r.invoiceNumber,
    ]),
  ];
  const csv = lines.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";

  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "orders.exported",
    meta: { rows: rows.length },
  });

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="jnl-orders_${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
```

- [ ] **Step 3: Write `app/api/admin/orders/[id]/route.ts`**

```typescript
import { NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { getAdminOrderDetail } from "@/lib/dal/admin-orders";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const order = await getAdminOrderDetail(id);
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }
  return NextResponse.json({ order });
}
```

- [ ] **Step 4: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 5: Commit**

```bash
git add app/api/admin/orders
git commit -m "Add admin orders list, CSV export, and detail routes"
```

---

### Task 12: Order fulfillment and tracking domain logic

**Files:**
- Create: `lib/orders/fulfillment.ts`
- Test: `lib/orders/fulfillment.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { makeOrder } from "./create";
import { updateFulfillment, addTrackingEvent } from "./fulfillment";

describe("updateFulfillment", () => {
  let userId: string;
  let productId: string;
  let orderId: string;

  beforeEach(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Fulfillment Test User",
        email: `fulfillment-test-${Date.now()}-${Math.random()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const product = await prisma.product.create({
      data: {
        sku: `FULFILLMENT-TEST-${Date.now()}-${Math.random()}`,
        name: "Fulfillment Test Product",
        category: "Test",
        priceCents: 2000,
        stock: 10,
        active: true,
      },
    });
    productId = product.id;

    const order = await makeOrder({
      userId,
      method: "card",
      contact: { name: "Jane", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [
          {
            id: productId,
            name: "Fulfillment Test Product",
            sku: "FULFILLMENT-TEST",
            unitCents: 2000,
            qty: 1,
            weightKg: 1,
            category: "Test",
          },
        ],
        subtotalCents: 2000,
        shippingCents: 0,
        shippingMethod: "standard",
        shippingLabel: "3-5 business days",
        taxCents: 0,
        taxLabel: "",
        taxRate: 0,
        totalCents: 2000,
        currency: "cad",
      },
      idempotencyKey: `fulfillment-test-${Date.now()}-${Math.random()}`,
    });
    orderId = order.id;
  });

  afterEach(async () => {
    await prisma.trackingEvent.deleteMany({ where: { shipment: { orderId } } });
    await prisma.shipment.deleteMany({ where: { orderId } });
    await prisma.orderEvent.deleteMany({ where: { orderId } });
    await prisma.orderLine.deleteMany({ where: { orderId } });
    await prisma.order.delete({ where: { id: orderId } });
    await prisma.product.delete({ where: { id: productId } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("rejects marking shipped with no tracking number and none on file", async () => {
    const result = await updateFulfillment(orderId, { to: "shipped", actor: "admin" });
    expect(result.ok).toBe(false);
  });

  it("marks processing with no tracking number required", async () => {
    const result = await updateFulfillment(orderId, { to: "processing", actor: "admin" });
    expect(result.ok).toBe(true);
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    expect(order?.fulfillmentStatus).toBe("processing");
  });

  it("marks shipped with a tracking number, creates a shipment, and estimates delivery", async () => {
    const result = await updateFulfillment(orderId, {
      to: "shipped",
      actor: "admin",
      carrier: "Canada Post",
      trackingNumber: "CP123456789CA",
      trackingUrl: "https://www.canadapost.ca/track/CP123456789CA",
    });
    expect(result.ok).toBe(true);

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    expect(order?.fulfillmentStatus).toBe("shipped");
    expect(order?.estimateDeliveryAt).not.toBe("");

    const shipment = await prisma.shipment.findUnique({
      where: { orderId },
      include: { trackingEvents: true },
    });
    expect(shipment?.trackingNumber).toBe("CP123456789CA");
    expect(shipment?.trackingEvents.length).toBeGreaterThanOrEqual(1);
  });

  it("rejects a tracking URL that doesn't start with http(s)://", async () => {
    const result = await updateFulfillment(orderId, {
      to: "shipped",
      actor: "admin",
      trackingNumber: "CP123",
      trackingUrl: "ftp://example.com",
    });
    expect(result.ok).toBe(false);
  });

  it("rejects an illegal fulfillment transition", async () => {
    const result = await updateFulfillment(orderId, { to: "delivered", actor: "admin" });
    expect(result.ok).toBe(false);
  });

  it("requires an existing shipment before adding a manual tracking event", async () => {
    const result = await addTrackingEvent(orderId, { status: "in_transit", description: "On the way" });
    expect(result.ok).toBe(false);
  });

  it("appends a manual tracking event once a shipment exists", async () => {
    await updateFulfillment(orderId, {
      to: "shipped",
      actor: "admin",
      trackingNumber: "CP999",
    });
    const result = await addTrackingEvent(orderId, {
      status: "in_transit",
      description: "Arrived at sorting facility",
      location: "Toronto, ON",
    });
    expect(result.ok).toBe(true);

    const shipment = await prisma.shipment.findUnique({
      where: { orderId },
      include: { trackingEvents: true },
    });
    expect(shipment?.trackingEvents.some((e) => e.label === "Arrived at sorting facility")).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/orders/fulfillment.test.ts`
Expected: FAIL — `fulfillment.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/orders/fulfillment.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/orders/fulfillment.ts lib/orders/fulfillment.test.ts
git commit -m "Add order fulfillment and manual tracking domain logic"
```

---

### Task 13: Fulfillment and tracking API routes

**Files:**
- Create: `app/api/admin/orders/[id]/fulfillment/route.ts`
- Create: `app/api/admin/orders/[id]/tracking/route.ts`

- [ ] **Step 1: Write `app/api/admin/orders/[id]/fulfillment/route.ts`**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { updateFulfillment } from "@/lib/orders/fulfillment";
import { getAdminOrderDetail } from "@/lib/dal/admin-orders";
import { logAudit } from "@/lib/audit";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!body?.fulfillmentStatus) {
    return NextResponse.json({ error: "fulfillmentStatus is required" }, { status: 422 });
  }

  const result = await updateFulfillment(id, {
    to: body.fulfillmentStatus,
    actor: staff.name,
    carrier: body.carrier,
    trackingNumber: body.trackingNumber,
    trackingUrl: body.trackingUrl,
    note: body.note,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 422 });
  }

  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "order.fulfillment_changed",
    target: "order",
    targetId: id,
    meta: { to: body.fulfillmentStatus, trackingNumber: body.trackingNumber ?? "" },
  });

  const order = await getAdminOrderDetail(id);
  return NextResponse.json({ order });
}
```

- [ ] **Step 2: Write `app/api/admin/orders/[id]/tracking/route.ts`**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { addTrackingEvent } from "@/lib/orders/fulfillment";
import { logAudit } from "@/lib/audit";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);

  const result = await addTrackingEvent(id, {
    status: body?.status,
    description: body?.description,
    location: body?.location,
    actor: staff.name,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 409 });
  }

  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "order.tracking_added",
    target: "order",
    targetId: id,
    meta: { status: body?.status ?? "", description: body?.description ?? "" },
  });

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 3: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 4: Commit**

```bash
git add "app/api/admin/orders/[id]/fulfillment" "app/api/admin/orders/[id]/tracking"
git commit -m "Add admin fulfillment-update and manual-tracking routes"
```

---

### Task 14: Orders list page

**Files:**
- Create: `components/admin/orders-filter-bar.tsx`
- Create: `app/admin/orders/page.tsx`

- [ ] **Step 1: Write `components/admin/orders-filter-bar.tsx`**

```tsx
"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

export function OrdersFilterBar() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(searchParams.get("q") ?? "");

  function apply(overrides: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(overrides)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    router.push(`/admin/orders?${params.toString()}`);
  }

  return (
    <div className="flex flex-wrap gap-3">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && apply({ q })}
        placeholder="Search number, name, email, phone..."
        className="w-64 rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <select
        defaultValue={searchParams.get("paymentStatus") ?? ""}
        onChange={(e) => apply({ paymentStatus: e.target.value || null })}
        className="rounded-md border border-jnl-line px-3 py-2 text-sm"
      >
        <option value="">Any payment status</option>
        <option value="requires_payment">Awaiting payment</option>
        <option value="processing">Processing</option>
        <option value="paid">Paid</option>
        <option value="failed">Failed</option>
        <option value="cancelled">Cancelled</option>
      </select>
      <select
        defaultValue={searchParams.get("fulfillmentStatus") ?? ""}
        onChange={(e) => apply({ fulfillmentStatus: e.target.value || null })}
        className="rounded-md border border-jnl-line px-3 py-2 text-sm"
      >
        <option value="">Any fulfillment status</option>
        <option value="unfulfilled">Not fulfilled</option>
        <option value="processing">Preparing</option>
        <option value="shipped">Shipped</option>
        <option value="out_for_delivery">Out for delivery</option>
        <option value="delivered">Delivered</option>
        <option value="cancelled">Cancelled</option>
      </select>
    </div>
  );
}
```

- [ ] **Step 2: Write `app/admin/orders/page.tsx`**

```tsx
import Link from "next/link";
import { redirect } from "next/navigation";
import type { PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { getCurrentStaff } from "@/lib/dal/auth";
import { listAdminOrders } from "@/lib/dal/admin-orders";
import { OrdersFilterBar } from "@/components/admin/orders-filter-bar";

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    paymentStatus?: string;
    fulfillmentStatus?: string;
  }>;
}) {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");

  const params = await searchParams;
  const { total, orders } = await listAdminOrders({
    q: params.q,
    paymentStatus: params.paymentStatus as PaymentStatus | undefined,
    fulfillmentStatus: params.fulfillmentStatus as FulfillmentStatus | undefined,
  });

  const csvParams = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v) as [string, string][]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <OrdersFilterBar />
        <a href={`/api/admin/orders/csv?${csvParams.toString()}`} className="text-sm font-medium text-jnl-accent">
          Export CSV
        </a>
      </div>
      <p className="text-sm text-jnl-muted">{total} orders</p>
      <div className="overflow-x-auto rounded-lg border border-jnl-line">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-jnl-line text-left text-jnl-muted">
              <th className="p-3">Order</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Payment</th>
              <th className="p-3">Fulfillment</th>
              <th className="p-3">Total</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b border-jnl-line last:border-0 hover:bg-jnl-navy/5">
                <td className="p-3">
                  <Link href={`/admin/orders/${o.id}`} className="font-medium text-jnl-accent">
                    {o.number}
                  </Link>
                  <p className="text-jnl-muted">{o.createdAt.toLocaleDateString("en-CA")}</p>
                </td>
                <td className="p-3">
                  <p>{o.customerName}</p>
                  <p className="text-jnl-muted">{o.customerEmail}</p>
                </td>
                <td className="p-3 capitalize">{o.paymentStatus.replace(/_/g, " ")}</td>
                <td className="p-3 capitalize">{o.fulfillmentStatus.replace(/_/g, " ")}</td>
                <td className="p-3">${(o.totalCents / 100).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify**

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all three succeed with no errors.

- [ ] **Step 4: Commit**

```bash
git add components/admin/orders-filter-bar.tsx app/admin/orders/page.tsx
git commit -m "Add admin Orders list page"
```

---

### Task 15: Order detail page

**Files:**
- Create: `components/admin/fulfillment-form.tsx`
- Create: `components/admin/tracking-form.tsx`
- Create: `app/admin/orders/[id]/page.tsx`

- [ ] **Step 1: Write `components/admin/fulfillment-form.tsx`**

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

const STATUSES = ["unfulfilled", "processing", "shipped", "out_for_delivery", "delivered", "cancelled"];

export function FulfillmentForm({
  orderId,
  currentStatus,
}: {
  orderId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [to, setTo] = useState(currentStatus);
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    const res = await fetch(`/api/admin/orders/${orderId}/fulfillment`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fulfillmentStatus: to, carrier, trackingNumber, trackingUrl, note }),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not update fulfillment");
      return;
    }
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-jnl-line p-4">
      <h3 className="font-semibold">Update fulfillment</h3>
      <select
        value={to}
        onChange={(e) => setTo(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm capitalize"
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s.replace(/_/g, " ")}
          </option>
        ))}
      </select>
      <div className="grid grid-cols-2 gap-2">
        <input
          placeholder="Carrier"
          value={carrier}
          onChange={(e) => setCarrier(e.target.value)}
          className="rounded-md border border-jnl-line px-3 py-2 text-sm"
        />
        <input
          placeholder="Tracking number"
          value={trackingNumber}
          onChange={(e) => setTrackingNumber(e.target.value)}
          className="rounded-md border border-jnl-line px-3 py-2 text-sm"
        />
      </div>
      <input
        placeholder="Tracking URL (https://...)"
        value={trackingUrl}
        onChange={(e) => setTrackingUrl(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <input
        placeholder="Note (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSaving} size="sm">
        {isSaving ? "Saving..." : "Update"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 2: Write `components/admin/tracking-form.tsx`**

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function TrackingForm({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    const res = await fetch(`/api/admin/orders/${orderId}/tracking`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, description, location }),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not add this tracking event");
      return;
    }
    setDescription("");
    setLocation("");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-jnl-line p-4">
      <h3 className="font-semibold">Add tracking event</h3>
      <input
        placeholder="Status (e.g. in_transit)"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <input
        placeholder="Description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <input
        placeholder="Location (optional)"
        value={location}
        onChange={(e) => setLocation(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSaving} size="sm">
        {isSaving ? "Adding..." : "Add event"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 3: Write `app/admin/orders/[id]/page.tsx`**

```tsx
import { redirect, notFound } from "next/navigation";
import { getCurrentStaff } from "@/lib/dal/auth";
import { getAdminOrderDetail } from "@/lib/dal/admin-orders";
import { FulfillmentForm } from "@/components/admin/fulfillment-form";
import { TrackingForm } from "@/components/admin/tracking-form";

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");

  const { id } = await params;
  const order = await getAdminOrderDetail(id);
  if (!order) notFound();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-jnl-muted">Order</p>
        <h2 className="text-xl font-semibold">{order.number}</h2>
        <p className="text-sm text-jnl-muted">
          {order.customerName} · {order.customerEmail} · {order.customerPhone}
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-lg border border-jnl-line p-4">
          <h3 className="font-semibold">Items</h3>
          {order.lines.map((line) => (
            <div key={line.id} className="flex justify-between py-1 text-sm">
              <span>
                {line.name} × {line.qty} ({line.sku})
              </span>
              <span>${(line.lineCents / 100).toFixed(2)}</span>
            </div>
          ))}
          <div className="mt-3 flex justify-between border-t border-jnl-line pt-3 font-semibold text-sm">
            <span>Total</span>
            <span>${(order.totalCents / 100).toFixed(2)}</span>
          </div>
          {order.invoice && (
            <a
              href={`/api/admin/invoices/${order.invoice.id}/pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-block text-sm font-medium text-jnl-accent"
            >
              Download invoice {order.invoice.number}
            </a>
          )}
        </div>

        <div className="space-y-4">
          <FulfillmentForm orderId={order.id} currentStatus={order.fulfillmentStatus} />
          {order.shipment && <TrackingForm orderId={order.id} />}
        </div>
      </div>

      <div className="rounded-lg border border-jnl-line p-4">
        <h3 className="font-semibold">Event timeline</h3>
        <ol className="mt-2 space-y-2">
          {order.events.map((event) => (
            <li key={event.id} className="text-sm">
              <span className="font-medium">{event.label}</span>{" "}
              <span className="text-jnl-muted">
                — {event.at.toLocaleString("en-CA")} · {event.actor}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="rounded-lg border border-jnl-line p-4">
        <h3 className="font-semibold">Recent audit entries</h3>
        <ol className="mt-2 space-y-1">
          {order.auditEntries.map((entry) => (
            <li key={entry.id} className="text-sm text-jnl-muted">
              {entry.at.toLocaleString("en-CA")} · {entry.actor} · {entry.action}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Verify**

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all three succeed with no errors.

- [ ] **Step 5: Commit**

```bash
git add components/admin/fulfillment-form.tsx components/admin/tracking-form.tsx "app/admin/orders/[id]/page.tsx"
git commit -m "Add admin order detail page with fulfillment and tracking forms"
```

---

### Task 16: Invoice PDF generation and numbering

**Files:**
- Create: `lib/invoices.ts`
- Test: `lib/invoices.test.ts`

This is the invoice/PDF infrastructure the Payments phase deferred to Admin Dashboard ("admin will send the invoice manually"). It reuses the exact storage convention the Customer Dashboard phase's `GET /api/invoices/[id]` route already expects (`INVOICE_STORAGE_DIR`, defaulting to `./storage/invoices`, filename `{invoiceId}.pdf`).

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it, afterEach } from "vitest";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { prisma } from "./prisma";
import { hashPassword } from "./auth/password";
import { createAdminInvoice } from "./invoices";

const STORAGE_DIR = process.env.INVOICE_STORAGE_DIR || path.join(process.cwd(), "storage", "invoices");

describe("createAdminInvoice", () => {
  let userId: string;
  let invoiceId: string | null = null;

  afterEach(async () => {
    if (invoiceId) {
      const filePath = path.join(STORAGE_DIR, `${invoiceId}.pdf`);
      if (existsSync(filePath)) rmSync(filePath);
      await prisma.invoice.deleteMany({ where: { id: invoiceId } });
      invoiceId = null;
    }
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  it("creates an invoice with a computed total and a PDF file on disk", async () => {
    const user = await prisma.user.create({
      data: {
        name: "Invoice Test Customer",
        email: `admin-invoice-test-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const invoice = await createAdminInvoice({
      userId: user.id,
      items: [
        { description: "Consulting hours", qty: 2, unitCents: 10000 },
        { description: "Materials", qty: 1, unitCents: 5000 },
      ],
      taxProvince: "ON",
      shippingCents: 0,
      paymentStatus: "unpaid",
      notes: "",
      actor: "admin",
    });
    invoiceId = invoice.id;

    expect(invoice.subtotalCents).toBe(25000);
    expect(invoice.taxCents).toBe(Math.round(25000 * 0.13));
    expect(invoice.totalCents).toBe(25000 + Math.round(25000 * 0.13));
    expect(invoice.number).toMatch(/^JNL-INV-\d{4}-\d{4}$/);

    const filePath = path.join(STORAGE_DIR, invoice.file);
    expect(existsSync(filePath)).toBe(true);
  });

  it("rejects an unknown tax province", async () => {
    const user = await prisma.user.create({
      data: {
        name: "Invoice Test Customer 2",
        email: `admin-invoice-test-2-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    await expect(
      createAdminInvoice({
        userId: user.id,
        items: [{ description: "Item", qty: 1, unitCents: 1000 }],
        taxProvince: "ZZ",
        shippingCents: 0,
        paymentStatus: "unpaid",
        notes: "",
        actor: "admin",
      })
    ).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/invoices.test.ts`
Expected: FAIL — `invoices.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { taxFor } from "./tax";

const STORAGE_DIR = process.env.INVOICE_STORAGE_DIR || path.join(process.cwd(), "storage", "invoices");

async function nextInvoiceNumber(tx: Prisma.TransactionClient): Promise<string> {
  const settings = await tx.settings.findUnique({ where: { id: 1 } });
  const prefix = settings?.invoicePrefix || "JNL";
  const year = new Date().getFullYear();
  const counter = await tx.counter.upsert({
    where: { key: "invoice" },
    create: { key: "invoice", value: 1 },
    update: { value: { increment: 1 } },
  });
  return `${prefix}-INV-${year}-${String(counter.value).padStart(4, "0")}`;
}

function renderInvoicePdf(invoice: {
  number: string;
  date: Date;
  customerName: string;
  customerEmail: string;
  items: { description: string; qty: number; unitCents: number }[];
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  taxLabel: string;
  totalCents: number;
  notes: string;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(20).text(`Invoice ${invoice.number}`, { align: "left" });
    doc.fontSize(10).text(invoice.date.toLocaleDateString("en-CA"));
    doc.moveDown();
    doc.fontSize(12).text(`Bill to: ${invoice.customerName}`);
    doc.fontSize(10).text(invoice.customerEmail);
    doc.moveDown();

    for (const item of invoice.items) {
      const lineTotal = ((item.unitCents * item.qty) / 100).toFixed(2);
      doc
        .fontSize(10)
        .text(`${item.description}  x${item.qty}  @ $${(item.unitCents / 100).toFixed(2)}  =  $${lineTotal}`);
    }
    doc.moveDown();
    doc.text(`Subtotal: $${(invoice.subtotalCents / 100).toFixed(2)}`);
    doc.text(`Shipping: $${(invoice.shippingCents / 100).toFixed(2)}`);
    doc.text(`${invoice.taxLabel || "Tax"}: $${(invoice.taxCents / 100).toFixed(2)}`);
    doc.fontSize(12).text(`Total: $${(invoice.totalCents / 100).toFixed(2)}`);
    if (invoice.notes) {
      doc.moveDown();
      doc.fontSize(10).text(invoice.notes);
    }
    doc.end();
  });
}

export type AdminInvoiceLineInput = { description: string; qty: number; unitCents: number };
export type CreateAdminInvoiceInput = {
  userId: string;
  items: AdminInvoiceLineInput[];
  taxProvince: string;
  shippingCents: number;
  paymentStatus: "unpaid" | "paid";
  notes: string;
  actor: string;
  issueDate?: string;
  dueDate?: string;
};

export async function createAdminInvoice(input: CreateAdminInvoiceInput) {
  const user = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!user) throw new Error("Select a registered customer");
  if (input.items.length === 0) throw new Error("Add at least one line item");
  if (input.items.length > 20) throw new Error("A maximum of 20 line items is allowed");

  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const taxRates = (settings?.tax as { rates?: Record<string, { rate: number; label: string }> } | null)?.rates ?? {};

  const subtotalCents = input.items.reduce((sum, item) => sum + item.unitCents * item.qty, 0);
  let taxCents = 0;
  let taxLabel = "";
  let taxRate = 0;
  if (input.taxProvince) {
    if (!taxRates[input.taxProvince]) throw new Error("Unknown tax province");
    const tax = taxFor({
      province: input.taxProvince,
      taxableCents: subtotalCents + input.shippingCents,
      rates: taxRates,
    });
    taxCents = tax.cents;
    taxLabel = tax.label;
    taxRate = tax.rate;
  }
  const totalCents = subtotalCents + input.shippingCents + taxCents;

  const invoice = await prisma.$transaction(async (tx) => {
    const number = await nextInvoiceNumber(tx);
    return tx.invoice.create({
      data: {
        number,
        type: "invoice",
        source: "admin",
        userId: user.id,
        date: input.issueDate ? new Date(input.issueDate) : new Date(),
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        subtotalCents,
        shippingCents: input.shippingCents,
        taxCents,
        taxLabel,
        taxRate,
        totalCents,
        paymentStatus: input.paymentStatus,
        notes: input.notes,
        createdBy: input.actor,
        snapshot: {
          customer: { name: user.name, email: user.email },
          items: input.items,
        },
        file: "",
      },
    });
  });

  const pdf = await renderInvoicePdf({
    number: invoice.number,
    date: invoice.date,
    customerName: user.name,
    customerEmail: user.email,
    items: input.items,
    subtotalCents,
    shippingCents: input.shippingCents,
    taxCents,
    taxLabel,
    totalCents,
    notes: input.notes,
  });

  mkdirSync(STORAGE_DIR, { recursive: true });
  const filename = `${invoice.id}.pdf`;
  writeFileSync(path.join(STORAGE_DIR, filename), pdf);

  return prisma.invoice.update({
    where: { id: invoice.id },
    data: { file: filename, bytes: pdf.length },
  });
}

export async function buildReceiptPdf(order: {
  number: string;
  customerName: string;
  customerEmail: string;
  totalCents: number;
  currency: string;
  paymentStatus: string;
  method: string;
  sandbox: boolean;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(20).text(`Receipt — Order ${order.number}`);
    if (order.sandbox) {
      doc.fontSize(10).fillColor("red").text("TEST / SANDBOX RECEIPT — no real payment was taken").fillColor("black");
    }
    doc.moveDown();
    doc.fontSize(12).text(`Customer: ${order.customerName}`);
    doc.fontSize(10).text(order.customerEmail);
    doc.moveDown();
    doc.fontSize(10).text("Method: Credit / debit card");
    doc.text(`Status: ${order.paymentStatus}`);
    doc.fontSize(12).text(`Amount: $${(order.totalCents / 100).toFixed(2)} ${order.currency.toUpperCase()}`);
    doc.end();
  });
}

export function receiptFilename(orderNumber: string): string {
  return `receipt-${orderNumber}`;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/invoices.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/invoices.ts lib/invoices.test.ts
git commit -m "Add invoice and receipt PDF generation with Counter-based numbering"
```

---

### Task 17: Customer picker and invoices API routes

**Files:**
- Create: `app/api/admin/customers/options/route.ts`
- Create: `app/api/admin/invoices/route.ts`
- Create: `app/api/admin/invoices/[id]/pdf/route.ts`

- [ ] **Step 1: Write `app/api/admin/customers/options/route.ts`**

```typescript
import { NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const users = await prisma.user.findMany({ select: { id: true, name: true, email: true } });
  users.sort((a, b) => a.name.localeCompare(b.name));
  return NextResponse.json({ customers: users });
}
```

- [ ] **Step 2: Write `app/api/admin/invoices/route.ts`**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { createAdminInvoice } from "@/lib/invoices";
import { logAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const q = request.nextUrl.searchParams.get("q")?.toLowerCase() ?? "";
  const invoices = await prisma.invoice.findMany({ orderBy: { date: "desc" } });
  const filtered = q
    ? invoices.filter((inv) => {
        const snapshot = inv.snapshot as { customer?: { name?: string; email?: string } } | null;
        return [inv.number, inv.orderNumber, snapshot?.customer?.name, snapshot?.customer?.email]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
    : invoices;

  return NextResponse.json({ invoices: filtered });
}

export async function POST(request: NextRequest) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const body = await request.json().catch(() => null);
  if (!body?.userId || !Array.isArray(body.items)) {
    return NextResponse.json({ error: "A customer and at least one line item are required" }, { status: 422 });
  }

  try {
    const invoice = await createAdminInvoice({
      userId: body.userId,
      items: body.items.slice(0, 20).map((item: { description?: string; qty?: number; unitCents?: number }) => ({
        description: String(item.description ?? "").slice(0, 200),
        qty: Math.max(1, Math.min(999, Math.round(Number(item.qty) || 0))),
        unitCents: Math.max(0, Math.round(Number(item.unitCents) || 0)),
      })),
      taxProvince: String(body.taxProvince ?? "").toUpperCase(),
      shippingCents: Math.max(0, Math.round(Number(body.shippingCents) || 0)),
      paymentStatus: body.paymentStatus === "paid" ? "paid" : "unpaid",
      notes: String(body.notes ?? "").slice(0, 800),
      actor: staff.name,
      issueDate: body.issueDate,
      dueDate: body.dueDate,
    });

    await logAudit({
      actor: staff.name,
      actorId: staff.id ?? "",
      role: staff.role,
      action: "invoice.created",
      target: "invoice",
      targetId: invoice.id,
      meta: { number: invoice.number, userId: body.userId, totalCents: invoice.totalCents },
    });

    return NextResponse.json({ invoice });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not create the invoice" },
      { status: 422 }
    );
  }
}
```

- [ ] **Step 3: Write `app/api/admin/invoices/[id]/pdf/route.ts`**

```typescript
import { NextResponse } from "next/server";
import { createReadStream, existsSync } from "node:fs";
import path from "node:path";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

const INVOICE_STORAGE_DIR =
  process.env.INVOICE_STORAGE_DIR || path.join(process.cwd(), "storage", "invoices");

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const invoice = await prisma.invoice.findUnique({ where: { id } });
  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  const filePath = path.join(INVOICE_STORAGE_DIR, invoice.file);
  if (!existsSync(filePath)) {
    return NextResponse.json({ error: "Invoice file missing" }, { status: 404 });
  }

  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "invoice.downloaded",
    target: "invoice",
    targetId: invoice.id,
  });

  const nodeStream = createReadStream(filePath);
  const webStream = new ReadableStream<Uint8Array>({
    start(controller) {
      nodeStream.on("data", (chunk) => controller.enqueue(chunk as Uint8Array));
      nodeStream.on("end", () => controller.close());
      nodeStream.on("error", (err) => controller.error(err));
    },
    cancel() {
      nodeStream.destroy();
    },
  });

  return new NextResponse(webStream, {
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${invoice.number}.pdf"`,
    },
  });
}
```

- [ ] **Step 4: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 5: Commit**

```bash
git add app/api/admin/customers app/api/admin/invoices
git commit -m "Add admin customer picker and invoices list/create/download routes"
```

---

### Task 18: Invoices page

**Files:**
- Create: `components/admin/invoice-form.tsx`
- Create: `app/admin/invoices/page.tsx`

- [ ] **Step 1: Write `components/admin/invoice-form.tsx`**

```tsx
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type Customer = { id: string; name: string; email: string };
type LineItem = { description: string; qty: number; unitCents: number };

export function InvoiceForm({ onCreated, onCancel }: { onCreated: () => void; onCancel: () => void }) {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [userId, setUserId] = useState("");
  const [items, setItems] = useState<LineItem[]>([{ description: "", qty: 1, unitCents: 0 }]);
  const [taxProvince, setTaxProvince] = useState("");
  const [shippingCents, setShippingCents] = useState(0);
  const [paymentStatus, setPaymentStatus] = useState<"unpaid" | "paid">("unpaid");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/customers/options")
      .then((res) => res.json())
      .then((data) => setCustomers(data.customers ?? []));
  }, []);

  function updateItem(index: number, patch: Partial<LineItem>) {
    setItems((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    const res = await fetch("/api/admin/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, items, taxProvince, shippingCents, paymentStatus, notes }),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not create the invoice");
      return;
    }
    router.refresh();
    onCreated();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-jnl-line p-6">
      <label className="block text-sm">
        Customer
        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          required
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        >
          <option value="">Select a customer</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.email})
            </option>
          ))}
        </select>
      </label>

      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="grid grid-cols-[1fr_80px_100px] gap-2">
            <input
              placeholder="Description"
              value={item.description}
              onChange={(e) => updateItem(i, { description: e.target.value })}
              className="rounded-md border border-jnl-line px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={1}
              value={item.qty}
              onChange={(e) => updateItem(i, { qty: Number(e.target.value) })}
              className="rounded-md border border-jnl-line px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={0}
              step="0.01"
              placeholder="Unit $"
              value={item.unitCents / 100}
              onChange={(e) => updateItem(i, { unitCents: Math.round(Number(e.target.value) * 100) })}
              className="rounded-md border border-jnl-line px-3 py-2 text-sm"
            />
          </div>
        ))}
        <button
          type="button"
          onClick={() => setItems((current) => [...current, { description: "", qty: 1, unitCents: 0 }])}
          className="text-sm font-medium text-jnl-accent"
        >
          + Add line item
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <label className="block text-sm">
          Tax province
          <input
            value={taxProvince}
            onChange={(e) => setTaxProvince(e.target.value.toUpperCase())}
            maxLength={2}
            placeholder="ON"
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Shipping ($)
          <input
            type="number"
            min={0}
            step="0.01"
            value={shippingCents / 100}
            onChange={(e) => setShippingCents(Math.round(Number(e.target.value) * 100))}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
      </div>

      <label className="block text-sm">
        Payment status
        <select
          value={paymentStatus}
          onChange={(e) => setPaymentStatus(e.target.value as "unpaid" | "paid")}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        >
          <option value="unpaid">Unpaid</option>
          <option value="paid">Paid (manual marker, not a real payment)</option>
        </select>
      </label>

      <label className="block text-sm">
        Notes
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={800}
          rows={3}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex gap-3">
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Creating..." : "Create invoice"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
```

- [ ] **Step 2: Write `app/admin/invoices/page.tsx`**

```tsx
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { InvoiceForm } from "@/components/admin/invoice-form";

type Invoice = {
  id: string;
  number: string;
  type: string;
  date: string;
  orderNumber: string;
  totalCents: number;
  paymentStatus: string;
};

export default function AdminInvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [showForm, setShowForm] = useState(false);

  async function load() {
    const res = await fetch("/api/admin/invoices");
    const data = await res.json();
    setInvoices(data.invoices ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-between">
        <h2 className="text-lg font-semibold">Invoices</h2>
        <Button type="button" onClick={() => setShowForm(true)}>
          New invoice
        </Button>
      </div>

      {showForm && (
        <InvoiceForm
          onCreated={() => {
            setShowForm(false);
            load();
          }}
          onCancel={() => setShowForm(false)}
        />
      )}

      {invoices.length === 0 ? (
        <div className="rounded-lg border border-jnl-line p-12 text-center">
          <p className="text-lg font-semibold">No invoices yet</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-jnl-line">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-jnl-line text-left text-jnl-muted">
                <th className="p-3">Number</th>
                <th className="p-3">Type</th>
                <th className="p-3">Date</th>
                <th className="p-3">Order</th>
                <th className="p-3">Total</th>
                <th className="p-3">Status</th>
                <th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id} className="border-b border-jnl-line last:border-0">
                  <td className="p-3 font-mono">{inv.number}</td>
                  <td className="p-3 capitalize">{inv.type.replace("_", " ")}</td>
                  <td className="p-3">{new Date(inv.date).toLocaleDateString("en-CA")}</td>
                  <td className="p-3">{inv.orderNumber || "—"}</td>
                  <td className="p-3">${(inv.totalCents / 100).toFixed(2)}</td>
                  <td className="p-3 capitalize">{inv.paymentStatus}</td>
                  <td className="p-3">
                    <a
                      href={`/api/admin/invoices/${inv.id}/pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-jnl-accent"
                    >
                      PDF
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Verify**

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all three succeed with no errors.

- [ ] **Step 4: Commit**

```bash
git add components/admin/invoice-form.tsx app/admin/invoices/page.tsx
git commit -m "Add admin Invoices page with manual invoice creation"
```

---

### Task 19: Payments list and receipt download routes

**Files:**
- Create: `app/api/admin/payments/route.ts`
- Create: `app/api/admin/payments/[orderId]/receipt/route.ts`

- [ ] **Step 1: Write `app/api/admin/payments/route.ts`**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { isSandboxMode } from "@/lib/payments/provider-mode";

export async function GET(request: NextRequest) {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const orders = await prisma.order.findMany({
    where: {
      OR: [
        { paymentIntentId: { not: "" } },
        { paymentStatus: { in: ["failed", "requires_payment", "processing"] } },
      ],
    },
    include: { lines: true },
    orderBy: { createdAt: "desc" },
  });

  const statusFilter = request.nextUrl.searchParams.get("status");
  const rows = orders
    .filter((o) => !statusFilter || o.paymentStatus === statusFilter)
    .map((o) => ({
      orderId: o.id,
      orderNumber: o.number,
      createdAt: o.createdAt,
      customerName: o.customerName,
      amountCents: o.totalCents,
      currency: o.currency,
      paymentStatus: o.paymentStatus,
      itemSummary: o.lines.map((l) => `${l.qty}× ${l.name}`).join(", ").slice(0, 180),
      intentId: o.paymentIntentId,
      lastError: o.lastPaymentError,
      refundedCents: o.refundedCents,
      requiresAction: o.requiresAction,
    }));

  return NextResponse.json({ payments: rows, mode: isSandboxMode() ? "sandbox" : "stripe" });
}
```

- [ ] **Step 2: Write `app/api/admin/payments/[orderId]/receipt/route.ts`**

```typescript
import { NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { buildReceiptPdf, receiptFilename } from "@/lib/invoices";
import { logAudit } from "@/lib/audit";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ orderId: string }> }
) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { orderId } = await params;
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }
  if (!["paid", "partially_refunded", "refunded"].includes(order.paymentStatus)) {
    return NextResponse.json(
      { error: "A receipt exists only after a payment has been received" },
      { status: 409 }
    );
  }

  const intent = order.paymentIntentId
    ? await prisma.paymentIntent.findUnique({ where: { id: order.paymentIntentId } })
    : null;

  const pdf = await buildReceiptPdf({
    number: order.number,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    totalCents: order.totalCents,
    currency: order.currency,
    paymentStatus: order.paymentStatus,
    method: order.method,
    sandbox: intent?.sandbox ?? true,
  });

  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "receipt.downloaded",
    target: "order",
    targetId: order.id,
  });

  return new NextResponse(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, no-store",
      "Content-Disposition": `inline; filename="${receiptFilename(order.number)}.pdf"`,
    },
  });
}
```

- [ ] **Step 3: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 4: Commit**

```bash
git add app/api/admin/payments
git commit -m "Add admin payments list and receipt download routes"
```

---

### Task 20: Payments page

**Files:**
- Create: `app/admin/payments/page.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { isSandboxMode } from "@/lib/payments/provider-mode";

export default async function AdminPaymentsPage() {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");

  const orders = await prisma.order.findMany({
    where: {
      OR: [
        { paymentIntentId: { not: "" } },
        { paymentStatus: { in: ["failed", "requires_payment", "processing"] } },
      ],
    },
    orderBy: { createdAt: "desc" },
  });

  const sandbox = isSandboxMode();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Payments</h2>
        <span className="rounded-full bg-jnl-navy/10 px-3 py-1 text-xs">
          {sandbox ? "Sandbox mode" : "Stripe live"}
        </span>
      </div>
      <div className="overflow-x-auto rounded-lg border border-jnl-line">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-jnl-line text-left text-jnl-muted">
              <th className="p-3">Order</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Status</th>
              <th className="p-3">Amount</th>
              <th className="p-3">Refunds</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b border-jnl-line last:border-0">
                <td className="p-3">
                  <p className="font-medium">{o.number}</p>
                  <p className="font-mono text-xs text-jnl-muted">{o.paymentIntentId || "—"}</p>
                </td>
                <td className="p-3">{o.customerName}</td>
                <td className="p-3">
                  <span className="capitalize">{o.paymentStatus.replace(/_/g, " ")}</span>
                  {o.lastPaymentError && <p className="text-xs text-destructive">{o.lastPaymentError}</p>}
                </td>
                <td className="p-3">${(o.totalCents / 100).toFixed(2)}</td>
                <td className="p-3">
                  {o.refundedCents > 0 ? `$${(o.refundedCents / 100).toFixed(2)}` : "No refunds"}
                </td>
                <td className="p-3">
                  {["paid", "partially_refunded", "refunded"].includes(o.paymentStatus) && (
                    <a
                      href={`/api/admin/payments/${o.id}/receipt`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-jnl-accent"
                    >
                      Receipt
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all three succeed with no errors.

- [ ] **Step 3: Commit**

```bash
git add app/admin/payments/page.tsx
git commit -m "Add admin Payments page"
```

---

### Task 21: Final verification against the amended spec

No new files — this task re-verifies everything built in Tasks 1–20 together, end to end.

- [ ] **Step 1: Full suite**

```bash
npx vitest run
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all four succeed with no errors. The build's route list should include every `/admin/*` page and `/api/admin/*` route added by this plan.

- [ ] **Step 2: End-to-end admin flow**

```bash
docker compose up -d --wait
npx prisma db seed
npm run dev &
sleep 2

echo "=== admin login with master password ==="
curl -s -D /tmp/admin-headers.txt -X POST http://localhost:3000/api/admin/login -H "Content-Type: application/json" -d "{\"password\":\"$(grep ADMIN_PASSWORD .env | cut -d= -f2)\"}"
COOKIE=$(grep -i '^set-cookie' /tmp/admin-headers.txt | sed 's/.*jnl_staff_session=\([^;]*\).*/\1/' | tr -d '\r')

echo "=== sales JSON ==="
curl -s "http://localhost:3000/api/admin/sales" -H "Cookie: jnl_staff_session=$COOKIE" | head -c 300

echo "=== create a product, then edit it with a partial payload -- sku/weight/active must survive ==="
PRODUCT=$(curl -s -X POST http://localhost:3000/api/admin/products -H "Content-Type: application/json" -H "Cookie: jnl_staff_session=$COOKIE" -d '{"sku":"E2E-TEST-1","name":"E2E Product","category":"Test","priceCents":1500,"icon":"box","stock":5,"weightKg":2.2,"active":true}')
PRODUCT_ID=$(node -e "console.log(JSON.parse(process.argv[1]).product.id)" "$PRODUCT")
curl -s -X PATCH "http://localhost:3000/api/admin/products/$PRODUCT_ID" -H "Content-Type: application/json" -H "Cookie: jnl_staff_session=$COOKIE" -d '{"name":"E2E Product Renamed","priceCents":1800,"category":"Test","icon":"box","stock":4}'
node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.product.findUnique({ where: { id: '$PRODUCT_ID' } }).then((p) => { console.log('sku:', p.sku, '| weightKg:', p.weightKg, '| active:', p.active); return prisma.\$disconnect(); });
"

echo "=== quotes status update (the route that never existed in legacy) ==="
node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.quote.create({ data: { name: 'E2E Quote', details: 'test', status: 'new' } }).then((q) => console.log(q.id));
" > /tmp/quote-id.txt
QUOTE_ID=$(cat /tmp/quote-id.txt)
curl -s -X PATCH "http://localhost:3000/api/admin/quotes/$QUOTE_ID" -H "Content-Type: application/json" -H "Cookie: jnl_staff_session=$COOKIE" -d '{"status":"contacted"}'

echo "=== create an admin invoice for a real customer and download its PDF ==="
EMAIL="admin-invoice-e2e-$RANDOM@example.com"
curl -s -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d "{\"name\":\"Invoice E2E\",\"email\":\"$EMAIL\",\"password\":\"whatever12345\"}" -o /dev/null
CUSTOMER_ID=$(node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.user.findFirst({ where: { email: '$EMAIL' } }).then((u) => console.log(u.id));
")
INVOICE=$(curl -s -X POST http://localhost:3000/api/admin/invoices -H "Content-Type: application/json" -H "Cookie: jnl_staff_session=$COOKIE" -d "{\"userId\":\"$CUSTOMER_ID\",\"items\":[{\"description\":\"Test item\",\"qty\":2,\"unitCents\":5000}],\"taxProvince\":\"ON\",\"shippingCents\":0,\"paymentStatus\":\"unpaid\",\"notes\":\"\"}")
echo "$INVOICE"
INVOICE_ID=$(node -e "console.log(JSON.parse(process.argv[1]).invoice.id)" "$INVOICE")
curl -s -o /dev/null -w "invoice PDF: %{http_code}\n" "http://localhost:3000/api/admin/invoices/$INVOICE_ID/pdf" -H "Cookie: jnl_staff_session=$COOKIE"

echo "=== that same customer's /account/invoices page can see and download it too ==="
curl -s -D /tmp/customer-headers.txt -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\",\"password\":\"whatever12345\"}" -o /dev/null
CUSTOMER_COOKIE=$(grep -i '^set-cookie' /tmp/customer-headers.txt | sed 's/.*jnl_session=\([^;]*\).*/\1/' | tr -d '\r')
curl -s "http://localhost:3000/account/invoices" -H "Cookie: jnl_session=$CUSTOMER_COOKIE" | grep -o "JNL-INV-[0-9-]*"
curl -s -o /dev/null -w "customer invoice download: %{http_code}\n" "http://localhost:3000/api/invoices/$INVOICE_ID" -H "Cookie: jnl_session=$CUSTOMER_COOKIE"

kill %1
```

Expected: sales JSON returns real data; the product edit preserves `sku`/`weightKg`/`active` despite the partial payload (the core bug fix); the quote's status actually persists as "contacted"; the admin invoice creation succeeds and its PDF downloads with `200`; the SAME invoice shows up on the customer's own `/account/invoices` page (proving the storage convention is shared correctly between the Admin and Customer Dashboard phases) and downloads there too with `200`.

- [ ] **Step 3: Orders fulfillment flow**

```bash
npm run dev &
sleep 2

EMAIL="admin-orders-e2e-$RANDOM@example.com"
curl -s -D /tmp/orders-e2e-headers.txt -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d "{\"name\":\"Orders E2E\",\"email\":\"$EMAIL\",\"password\":\"whatever12345\"}" -o /dev/null
CUSTOMER_COOKIE=$(grep -i '^set-cookie' /tmp/orders-e2e-headers.txt | sed 's/.*jnl_session=\([^;]*\).*/\1/' | tr -d '\r')
PRODUCT_ID=$(node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.product.findFirst({ where: { active: true } }).then((p) => { console.log(p.id); return prisma.\$disconnect(); });
")
RESP=$(curl -s -X POST http://localhost:3000/api/checkout \
  -H "Content-Type: application/json" -H "Cookie: jnl_session=$CUSTOMER_COOKIE" -H "Idempotency-Key: admin-orders-e2e" \
  -d "{\"items\":[{\"id\":\"$PRODUCT_ID\",\"qty\":1}],\"postalCode\":\"M5V 3L9\",\"province\":\"ON\",\"method\":\"standard\",\"paymentMethod\":\"bank\",\"contact\":{\"name\":\"Jane\",\"email\":\"$EMAIL\",\"phone\":\"+1 416 555 0134\"},\"address\":{\"street\":\"1 Main St\",\"city\":\"Toronto\"}}")
ORDER_ID=$(node -e "console.log(JSON.parse(process.argv[1]).order.id)" "$RESP")

ADMIN_COOKIE=$(grep -i '^set-cookie' /tmp/admin-headers.txt | sed 's/.*jnl_staff_session=\([^;]*\).*/\1/' | tr -d '\r')

echo "=== fulfillment update rejected without a tracking number ==="
curl -s -X PATCH "http://localhost:3000/api/admin/orders/$ORDER_ID/fulfillment" -H "Content-Type: application/json" -H "Cookie: jnl_staff_session=$ADMIN_COOKIE" -d '{"fulfillmentStatus":"shipped"}'

echo "=== fulfillment update succeeds with a tracking number ==="
curl -s -X PATCH "http://localhost:3000/api/admin/orders/$ORDER_ID/fulfillment" -H "Content-Type: application/json" -H "Cookie: jnl_staff_session=$ADMIN_COOKIE" -d '{"fulfillmentStatus":"shipped","carrier":"Canada Post","trackingNumber":"CP123TEST"}'

echo "=== manual tracking event appended ==="
curl -s -X POST "http://localhost:3000/api/admin/orders/$ORDER_ID/tracking" -H "Content-Type: application/json" -H "Cookie: jnl_staff_session=$ADMIN_COOKIE" -d '{"status":"in_transit","description":"At sorting facility"}'

echo "=== orders CSV export includes this order with a correct (blank) invoice column ==="
curl -s "http://localhost:3000/api/admin/orders/csv" -H "Cookie: jnl_staff_session=$ADMIN_COOKIE" | grep -o "admin-orders-e2e[^,]*" | head -1

kill %1
```

Expected: the first fulfillment PATCH fails with the tracking-required error; the second succeeds; the tracking-event POST succeeds; the CSV export runs without error (confirming the invoice-lookup fix doesn't crash on orders with no invoice).

- [ ] **Step 4: Confirm every spec requirement this plan covers has a corresponding implementation**

Re-read `docs/superpowers/specs/2026-12-01-admin-commerce-ops-design.md` (as amended):
- ✅ Access model (`admin`/`super` via `requireStaff`) — enforced in every route built.
- ✅ Sales tab: ranges, KPIs, breakdowns, series, page views, CSV — Tasks 2–4.
- ✅ Products tab: full CRUD, the merge-not-replace fix, image resize-to-base64 — Tasks 5–7.
- ✅ Orders tab: list/filter/paginate, detail, fulfillment update with tracking-required rule, manual tracking events, CSV with the invoice-lookup fix, legacy status-patch route intentionally not ported — Tasks 10–15.
- ✅ Invoices tab: list, manual creation against a registered customer, PDF download, credit notes correctly absent — Tasks 16–18.
- ✅ Payments tab: derived view over orders, receipt download, refund summary always empty — Tasks 19–20.
- ✅ Quotes tab: the status-update fix, mailto reply link — Tasks 8–9.
- ✅ Audit logging on every mutating route per the spec's exact action names, Sales viewing/export correctly NOT audit-logged.

No gaps found within this plan's scope. Out of scope here (companion spec): Messages, Projects, Staff, Customers, Settings, Audit tabs.

No commit for this task — it only confirms prior commits are correct. If any check fails, go back to the relevant task and fix it before considering this phase complete.
