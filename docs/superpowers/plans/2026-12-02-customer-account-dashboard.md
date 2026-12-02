# Customer Account Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the customer-facing `/account` dashboard — order history, order detail (timeline, retry/cancel/pay), invoices, notifications, and profile/password management — reusing the order/payment infrastructure already shipped in the Checkout and Payments plans rather than rebuilding any of it.

**Architecture:** Each dashboard section is its own server-component route under `/account` (not a client-side tab switcher like legacy), fetching its initial data through a small DAL module per section. Interactive pieces (forms, mark-read, cancel/retry-pay buttons) are client components calling `/api/*` routes and then `router.refresh()`ing the server component rather than managing their own copy of server state. The order detail page's payment retry panel reuses `SandboxPaymentPanel`/`StripePaymentPanel` from the Payments plan unchanged.

**Tech Stack:** Next.js (App Router, server components), Prisma, Zod, no new dependencies.

**Reference spec:** `docs/superpowers/specs/2026-12-02-customer-account-dashboard-design.md`

---

### Task 1: Orders DAL

**Files:**
- Create: `lib/dal/orders.ts`
- Test: `lib/dal/orders.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { makeOrder } from "../orders/create";
import { getOrdersForUser, getOrderDetailForUser } from "./orders";

describe("orders DAL", () => {
  let ownerId: string;
  let otherId: string;
  let productId: string;
  let orderId: string;

  beforeAll(async () => {
    const owner = await prisma.user.create({
      data: {
        name: "Orders DAL Owner",
        email: `orders-dal-owner-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    ownerId = owner.id;

    const other = await prisma.user.create({
      data: {
        name: "Orders DAL Other",
        email: `orders-dal-other-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    otherId = other.id;

    const product = await prisma.product.create({
      data: {
        sku: `ORDERS-DAL-TEST-${Date.now()}`,
        name: "Orders DAL Test Product",
        category: "Test",
        priceCents: 2500,
        stock: 10,
        active: true,
      },
    });
    productId = product.id;

    const order = await makeOrder({
      userId: ownerId,
      method: "card",
      contact: { name: "Jane", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [
          {
            id: productId,
            name: "Orders DAL Test Product",
            sku: "ORDERS-DAL-TEST",
            unitCents: 2500,
            qty: 2,
            weightKg: 1,
            category: "Test",
          },
        ],
        subtotalCents: 5000,
        shippingCents: 1000,
        shippingMethod: "standard",
        shippingLabel: "Standard",
        taxCents: 650,
        taxLabel: "HST",
        taxRate: 13,
        totalCents: 6650,
        currency: "cad",
      },
      idempotencyKey: `orders-dal-test-${Date.now()}`,
    });
    orderId = order.id;
  });

  afterAll(async () => {
    await prisma.orderEvent.deleteMany({ where: { orderId } });
    await prisma.orderLine.deleteMany({ where: { orderId } });
    await prisma.order.delete({ where: { id: orderId } });
    await prisma.product.delete({ where: { id: productId } });
    await prisma.user.deleteMany({ where: { id: { in: [ownerId, otherId] } } });
  });

  it("lists only the owner's orders, newest first", async () => {
    const orders = await getOrdersForUser(ownerId);
    const found = orders.find((o) => o.id === orderId);
    expect(found?.itemCount).toBe(1);
    expect(found?.totalCents).toBe(6650);
  });

  it("returns no orders for a different user", async () => {
    const orders = await getOrdersForUser(otherId);
    expect(orders.map((o) => o.id)).not.toContain(orderId);
  });

  it("returns order detail for the owner", async () => {
    const detail = await getOrderDetailForUser(ownerId, orderId);
    expect(detail?.number).toMatch(/^JNL-\d{4}-\d{4}$/);
    expect(detail?.lines).toHaveLength(1);
    expect(detail?.lines[0].name).toBe("Orders DAL Test Product");
    expect(detail?.events.length).toBeGreaterThanOrEqual(2);
    expect(detail?.shipment).toBeNull();
  });

  it("returns null for a different user's order", async () => {
    const detail = await getOrderDetailForUser(otherId, orderId);
    expect(detail).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose up -d --wait && npx vitest run lib/dal/orders.test.ts`
Expected: FAIL — `orders.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/dal/orders.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/dal/orders.ts lib/dal/orders.test.ts
git commit -m "Add orders DAL for the customer account dashboard"
```

---

### Task 2: Invoices DAL

**Files:**
- Create: `lib/dal/invoices.ts`
- Test: `lib/dal/invoices.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { getInvoicesForUser } from "./invoices";

describe("invoices DAL", () => {
  let ownerId: string;
  let otherId: string;
  let invoiceId: string;

  beforeAll(async () => {
    const owner = await prisma.user.create({
      data: {
        name: "Invoices DAL Owner",
        email: `invoices-dal-owner-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    ownerId = owner.id;

    const other = await prisma.user.create({
      data: {
        name: "Invoices DAL Other",
        email: `invoices-dal-other-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    otherId = other.id;

    const invoice = await prisma.invoice.create({
      data: {
        number: `JNL-INV-TEST-${Date.now()}`,
        type: "invoice",
        source: "order",
        userId: ownerId,
        orderNumber: "JNL-2026-TEST",
        subtotalCents: 5000,
        totalCents: 5650,
        snapshot: {},
        file: "test-invoice.pdf",
      },
    });
    invoiceId = invoice.id;
  });

  afterAll(async () => {
    await prisma.invoice.delete({ where: { id: invoiceId } });
    await prisma.user.deleteMany({ where: { id: { in: [ownerId, otherId] } } });
  });

  it("lists only the owner's invoices", async () => {
    const invoices = await getInvoicesForUser(ownerId);
    expect(invoices.map((i) => i.id)).toContain(invoiceId);
  });

  it("returns no invoices for a different user", async () => {
    const invoices = await getInvoicesForUser(otherId);
    expect(invoices.map((i) => i.id)).not.toContain(invoiceId);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/dal/invoices.test.ts`
Expected: FAIL — `invoices.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
import { prisma } from "../prisma";
import type { InvoiceType } from "@prisma/client";

export type InvoiceSummary = {
  id: string;
  number: string;
  type: InvoiceType;
  date: Date;
  orderNumber: string;
  totalCents: number;
  currency: string;
  paymentStatus: string;
};

export async function getInvoicesForUser(userId: string): Promise<InvoiceSummary[]> {
  const invoices = await prisma.invoice.findMany({
    where: { userId },
    orderBy: { date: "desc" },
  });
  return invoices.map((invoice) => ({
    id: invoice.id,
    number: invoice.number,
    type: invoice.type,
    date: invoice.date,
    orderNumber: invoice.orderNumber,
    totalCents: invoice.totalCents,
    currency: invoice.currency,
    paymentStatus: invoice.paymentStatus,
  }));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/dal/invoices.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/dal/invoices.ts lib/dal/invoices.test.ts
git commit -m "Add invoices DAL for the customer account dashboard"
```

---

### Task 3: Notifications DAL

**Files:**
- Create: `lib/dal/notifications.ts`
- Test: `lib/dal/notifications.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { getNotificationsForUser } from "./notifications";

describe("notifications DAL", () => {
  let ownerId: string;
  let otherId: string;
  let notificationId: string;

  beforeAll(async () => {
    const owner = await prisma.user.create({
      data: {
        name: "Notifications DAL Owner",
        email: `notifications-dal-owner-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    ownerId = owner.id;

    const other = await prisma.user.create({
      data: {
        name: "Notifications DAL Other",
        email: `notifications-dal-other-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    otherId = other.id;

    const notification = await prisma.notification.create({
      data: {
        userId: ownerId,
        type: "payment",
        title: "Payment received",
        body: "We received your payment for order JNL-2026-TEST.",
      },
    });
    notificationId = notification.id;
  });

  afterAll(async () => {
    await prisma.notification.delete({ where: { id: notificationId } });
    await prisma.user.deleteMany({ where: { id: { in: [ownerId, otherId] } } });
  });

  it("lists only the owner's notifications", async () => {
    const notifications = await getNotificationsForUser(ownerId);
    expect(notifications.map((n) => n.id)).toContain(notificationId);
  });

  it("returns no notifications for a different user", async () => {
    const notifications = await getNotificationsForUser(otherId);
    expect(notifications.map((n) => n.id)).not.toContain(notificationId);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/dal/notifications.test.ts`
Expected: FAIL — `notifications.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
import { prisma } from "../prisma";

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  orderId: string | null;
  read: boolean;
  createdAt: Date;
};

export async function getNotificationsForUser(userId: string): Promise<NotificationItem[]> {
  const notifications = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  return notifications.map((notification) => ({
    id: notification.id,
    type: notification.type,
    title: notification.title,
    body: notification.body,
    orderId: notification.orderId,
    read: notification.read,
    createdAt: notification.createdAt,
  }));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/dal/notifications.test.ts`
Expected: PASS, 2 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/dal/notifications.ts lib/dal/notifications.test.ts
git commit -m "Add notifications DAL for the customer account dashboard"
```

---

### Task 4: Profile update validation

**Files:**
- Create: `lib/validations/account.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { z } from "zod";

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  phone: z.string().trim().max(40).optional(),
});
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
```

Expected: no output, exit 0.

- [ ] **Step 3: Commit**

```bash
git add lib/validations/account.ts
git commit -m "Add profile update validation schema"
```

---

### Task 5: "Payment received" notification on markOrderPaid

**Files:**
- Modify: `lib/orders/create.ts`
- Modify: `lib/orders/create.test.ts`

- [ ] **Step 1: Write the failing test**

In `lib/orders/create.test.ts`, add this test inside the existing `describe("makeOrder", ...)` block, after the `"marks an order paid only when the transition is legal"` test:

```typescript
  it("creates a 'Payment received' notification when marking an order paid", async () => {
    const order = await makeOrder({
      userId,
      method: "card",
      contact: { name: "Jane", email: "jane@example.com", phone: "+1 416 555 0134" },
      address: { street: "1 Main St", city: "Toronto", province: "ON", postalCode: "M5V 3L9" },
      quote: {
        lines: [],
        subtotalCents: 0,
        shippingCents: 0,
        shippingMethod: "standard",
        shippingLabel: "",
        taxCents: 0,
        taxLabel: "",
        taxRate: 0,
        totalCents: 0,
        currency: "cad",
      },
      idempotencyKey: `test-key-notif-${Date.now()}`,
    });

    await markOrderPaid(order.id);

    const notification = await prisma.notification.findFirst({ where: { orderId: order.id } });
    expect(notification?.title).toBe("Payment received");
    expect(notification?.body).toBe(`We received your payment for order ${order.number}.`);

    await prisma.notification.deleteMany({ where: { orderId: order.id } });
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/orders/create.test.ts`
Expected: FAIL — no notification is created yet.

- [ ] **Step 3: Write the implementation**

In `lib/orders/create.ts`, modify `markOrderPaid`:

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/orders/create.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/orders/create.ts lib/orders/create.test.ts
git commit -m "Create a notification when an order is marked paid"
```

---

### Task 6: "Payment failed" notification on payment_intent.payment_failed

**Files:**
- Modify: `lib/payments/events.ts`
- Modify: `lib/payments/events.test.ts`

- [ ] **Step 1: Capture the order number and add the failing test**

In `lib/payments/events.test.ts`, the existing `beforeEach` captures `orderId` from `makeOrder(...)`'s result. Add a sibling variable for the order number right next to it:

```typescript
  let orderId: string;
  let orderNumber: string;
```

and in the `beforeEach`, right after `orderId = order.id;`, add:

```typescript
    orderNumber = order.number;
```

Add this test inside the existing `describe("processPaymentEvent", ...)` block:

```typescript
  it("creates a 'Payment failed' notification on a payment_intent.payment_failed event", async () => {
    await processPaymentEvent({
      id: nextEventId(),
      type: "payment_intent.payment_failed",
      orderId,
      intentId: "pi_test_1",
      lastError: "Your card was declined.",
    });

    const notification = await prisma.notification.findFirst({ where: { orderId } });
    expect(notification?.title).toBe("Payment failed");
    expect(notification?.body).toBe(
      `We could not process the payment for order ${orderNumber}. You can try again with another card.`
    );
  });
```

In the existing `afterEach`, add a cleanup line for notifications (before the order itself is deleted):

```typescript
  afterEach(async () => {
    await prisma.notification.deleteMany({ where: { orderId } });
    await prisma.webhookEvent.deleteMany({ where: { id: { startsWith: "evt_test_" } } });
    await prisma.orderEvent.deleteMany({ where: { orderId } });
    await prisma.orderLine.deleteMany({ where: { orderId } });
    await prisma.order.delete({ where: { id: orderId } });
    await prisma.product.delete({ where: { id: productId } });
    await prisma.user.delete({ where: { id: userId } });
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/payments/events.test.ts`
Expected: FAIL — no notification is created yet.

- [ ] **Step 3: Write the implementation**

In `lib/payments/events.ts`, modify the `"payment_intent.payment_failed"` case:

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/payments/events.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/payments/events.ts lib/payments/events.test.ts
git commit -m "Create a notification when a payment fails"
```

---

### Task 7: Profile update route

**Files:**
- Create: `app/api/me/profile/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { profileUpdateSchema } from "@/lib/validations/account";

export async function PATCH(request: NextRequest) {
  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const body = await request.json().catch(() => null);
  const parsed = profileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile update" }, { status: 400 });
  }

  const data: { name?: string; phone?: string } = {};
  if (parsed.data.name !== undefined) data.name = parsed.data.name;
  if (parsed.data.phone !== undefined) data.phone = parsed.data.phone;

  const updated = await prisma.user.update({ where: { id: user.id }, data });

  return NextResponse.json({
    user: { id: updated.id, name: updated.name, email: updated.email, phone: updated.phone },
  });
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 3: Verify live**

```bash
docker compose up -d --wait
npm run dev &
sleep 2

EMAIL="account-profile-$RANDOM@example.com"
curl -s -D /tmp/profile-headers.txt -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d "{\"name\":\"Profile Test\",\"email\":\"$EMAIL\",\"password\":\"whatever12345\"}" -o /dev/null
COOKIE=$(grep -i '^set-cookie' /tmp/profile-headers.txt | sed 's/.*jnl_session=\([^;]*\).*/\1/' | tr -d '\r')

echo "=== update only phone, name should stay unchanged ==="
curl -s -X PATCH http://localhost:3000/api/me/profile -H "Content-Type: application/json" -H "Cookie: jnl_session=$COOKIE" -d '{"phone":"+1 416 555 0199"}'
echo
curl -s http://localhost:3000/api/auth/me -H "Cookie: jnl_session=$COOKIE"

kill %1
```

Expected: the PATCH response shows `"name":"Profile Test"` unchanged and `"phone":"+1 416 555 0199"`; the follow-up `GET /api/auth/me` confirms both fields persisted together.

- [ ] **Step 4: Commit**

```bash
git add app/api/me/profile/route.ts
git commit -m "Add PATCH /api/me/profile"
```

---

### Task 8: Mark-notifications-read route

**Files:**
- Create: `app/api/me/notifications/read/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";

export async function POST() {
  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  await prisma.notification.updateMany({
    where: { userId: user.id, read: false },
    data: { read: true },
  });

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 3: Commit**

```bash
git add app/api/me/notifications/read/route.ts
git commit -m "Add POST /api/me/notifications/read"
```

---

### Task 9: Invoice PDF download route

**Files:**
- Create: `app/api/invoices/[id]/route.ts`

Ownership is checked before anything is read from disk, matching legacy's exact precaution in `sendInvoice()`. Nothing in this migration creates `Invoice` rows or files yet, so this correctly 404s on every real request until Admin Dashboard phase starts writing them.

- [ ] **Step 1: Write the implementation**

```typescript
import { NextResponse } from "next/server";
import { createReadStream, existsSync } from "node:fs";
import path from "node:path";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";

const INVOICE_STORAGE_DIR =
  process.env.INVOICE_STORAGE_DIR || path.join(process.cwd(), "storage", "invoices");

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const { id } = await params;
  const invoice = await prisma.invoice.findFirst({ where: { id, userId: user.id } });
  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  const filePath = path.join(INVOICE_STORAGE_DIR, invoice.file);
  if (!existsSync(filePath)) {
    return NextResponse.json({ error: "Invoice file missing" }, { status: 404 });
  }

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
      "Content-Disposition": `inline; filename="${path.basename(invoice.file)}"`,
    },
  });
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 3: Verify live**

```bash
npm run dev &
sleep 2

EMAIL="account-invoice-$RANDOM@example.com"
curl -s -D /tmp/invoice-headers.txt -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d "{\"name\":\"Invoice Test\",\"email\":\"$EMAIL\",\"password\":\"whatever12345\"}" -o /dev/null
COOKIE=$(grep -i '^set-cookie' /tmp/invoice-headers.txt | sed 's/.*jnl_session=\([^;]*\).*/\1/' | tr -d '\r')

echo "=== no invoices exist for this user yet -- expect 404 ==="
curl -s -w "\nHTTP %{http_code}\n" http://localhost:3000/api/invoices/nonexistent-id -H "Cookie: jnl_session=$COOKIE"

kill %1
```

Expected: `404` with `{"error":"Invoice not found"}`.

- [ ] **Step 4: Commit**

```bash
git add app/api/invoices
git commit -m "Add invoice PDF download route"
```

---

### Task 10: Order status badges and account section nav

**Files:**
- Create: `components/account/order-status-badges.tsx`
- Create: `components/account/account-nav.tsx`

- [ ] **Step 1: Write `components/account/order-status-badges.tsx`**

```tsx
import type { PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { PAYMENT_LABEL, FULFILLMENT_LABEL } from "@/lib/orders/status";

const FAILED_PAYMENT: PaymentStatus[] = ["failed", "cancelled"];
const FAILED_FULFILLMENT: FulfillmentStatus[] = ["cancelled"];

export function OrderStatusBadges({
  paymentStatus,
  fulfillmentStatus,
}: {
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
}) {
  return (
    <span className="inline-flex gap-2">
      <span
        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
          FAILED_PAYMENT.includes(paymentStatus)
            ? "bg-destructive/10 text-destructive"
            : "bg-jnl-navy/10 text-jnl-navy"
        }`}
      >
        {PAYMENT_LABEL[paymentStatus]}
      </span>
      <span
        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
          FAILED_FULFILLMENT.includes(fulfillmentStatus)
            ? "bg-destructive/10 text-destructive"
            : "bg-jnl-navy/10 text-jnl-navy"
        }`}
      >
        {FULFILLMENT_LABEL[fulfillmentStatus]}
      </span>
    </span>
  );
}
```

- [ ] **Step 2: Write `components/account/account-nav.tsx`**

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SECTIONS = [
  { href: "/account", label: "Orders" },
  { href: "/account/invoices", label: "Invoices" },
  { href: "/account/notifications", label: "Notifications" },
  { href: "/account/profile", label: "Profile" },
];

export function AccountNav() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-2 border-b border-jnl-line pb-4">
      {SECTIONS.map((section) => {
        const isActive =
          section.href === "/account" ? pathname === "/account" : pathname.startsWith(section.href);
        return (
          <Link
            key={section.href}
            href={section.href}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              isActive ? "bg-jnl-accent text-white" : "text-jnl-muted hover:text-jnl-navy"
            }`}
          >
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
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
git add components/account/order-status-badges.tsx components/account/account-nav.tsx
git commit -m "Add order status badges and account section nav"
```

---

### Task 11: Account layout

**Files:**
- Create: `app/account/layout.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal/auth";
import { AccountNav } from "@/components/account/account-nav";
import { SignOutButton } from "@/components/shop/sign-out-button";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/account");

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Hello, {user.name.split(" ")[0]}</h1>
        <SignOutButton />
      </div>
      <AccountNav />
      <div className="mt-8">{children}</div>
    </div>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 3: Commit**

```bash
git add app/account/layout.tsx
git commit -m "Add account dashboard layout"
```

---

### Task 12: Order history list page

**Files:**
- Create: `app/account/page.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal/auth";
import { getOrdersForUser } from "@/lib/dal/orders";
import { OrderStatusBadges } from "@/components/account/order-status-badges";

export default async function AccountOrdersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/account");

  const orders = await getOrdersForUser(user.id);

  if (orders.length === 0) {
    return (
      <div className="rounded-lg border border-jnl-line p-12 text-center">
        <p className="text-lg font-semibold">No orders yet</p>
        <Link href="/shop" className="mt-2 inline-block font-medium text-jnl-accent">
          Start shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((order) => (
        <Link
          key={order.id}
          href={`/account/orders/${order.id}`}
          className="flex items-center justify-between gap-4 rounded-lg border border-jnl-line p-4 hover:border-jnl-accent"
        >
          <div>
            <p className="font-semibold">{order.number}</p>
            <p className="text-sm text-jnl-muted">
              {order.createdAt.toLocaleDateString("en-CA")} · {order.itemCount} item
              {order.itemCount === 1 ? "" : "s"}
            </p>
          </div>
          <OrderStatusBadges paymentStatus={order.paymentStatus} fulfillmentStatus={order.fulfillmentStatus} />
          <p className="font-semibold">${(order.totalCents / 100).toFixed(2)}</p>
        </Link>
      ))}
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
git add app/account/page.tsx
git commit -m "Add order history list page"
```

---

### Task 13: Order action components (cancel, retry-pay)

**Files:**
- Create: `components/account/cancel-order-button.tsx`
- Create: `components/account/order-payment-retry.tsx`

- [ ] **Step 1: Write `components/account/cancel-order-button.tsx`**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function CancelOrderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [isCancelling, setIsCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCancel() {
    setIsCancelling(true);
    setError(null);
    const res = await fetch(`/api/checkout/${orderId}/cancel`, { method: "POST" });
    const data = await res.json().catch(() => null);
    setIsCancelling(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not cancel this order");
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <Button type="button" variant="outline" disabled={isCancelling} onClick={handleCancel}>
        {isCancelling ? "Cancelling..." : "Cancel order"}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Write `components/account/order-payment-retry.tsx`**

```tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { SandboxPaymentPanel } from "@/components/checkout/sandbox-payment-panel";
import { StripePaymentPanel } from "@/components/checkout/stripe-payment-panel";

type RetryState = {
  mode: "sandbox" | "stripe";
  paymentIntentId: string;
  clientSecret: string;
  publishableKey: string;
};

export function OrderPaymentRetry({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [retry, setRetry] = useState<RetryState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startRetry = useCallback(async () => {
    setError(null);
    setRetry(null);
    const res = await fetch(`/api/checkout/${orderId}/retry`, { method: "POST" });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(data?.error ?? "Payment is unavailable right now");
      return;
    }
    setRetry({
      mode: data.mode,
      paymentIntentId: data.paymentIntentId,
      clientSecret: data.clientSecret,
      publishableKey: data.publishableKey ?? "",
    });
  }, [orderId]);

  useEffect(() => {
    // Fetches a fresh PaymentIntent from the server as soon as this panel
    // mounts -- there's nothing to derive locally, this is synchronizing
    // with an external system (the payment provider).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    startRetry();
  }, [startRetry]);

  async function handleConfirmed(status: string) {
    if (status === "succeeded") {
      await fetch(`/api/checkout/${orderId}/sync`, { method: "POST" });
      router.refresh();
      return;
    }
    if (status === "canceled") {
      setError("This payment was cancelled.");
      setRetry(null);
      return;
    }
    // requires_action / requires_payment_method -- stay on this panel; it
    // already surfaces its own inline error for a decline.
  }

  if (error) {
    return (
      <div>
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
        <button type="button" onClick={startRetry} className="mt-2 text-sm font-medium text-jnl-accent">
          Try again
        </button>
      </div>
    );
  }
  if (!retry) {
    return <p className="text-sm text-jnl-muted">Preparing payment...</p>;
  }

  return retry.mode === "sandbox" ? (
    <SandboxPaymentPanel paymentIntentId={retry.paymentIntentId} onConfirmed={handleConfirmed} />
  ) : (
    <StripePaymentPanel
      publishableKey={retry.publishableKey}
      clientSecret={retry.clientSecret}
      onConfirmed={handleConfirmed}
    />
  );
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
git add components/account/cancel-order-button.tsx components/account/order-payment-retry.tsx
git commit -m "Add order cancel and payment-retry components"
```

---

### Task 14: Order detail page

**Files:**
- Create: `app/account/orders/[id]/page.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/dal/auth";
import { getOrderDetailForUser } from "@/lib/dal/orders";
import { OrderStatusBadges } from "@/components/account/order-status-badges";
import { CancelOrderButton } from "@/components/account/cancel-order-button";
import { OrderPaymentRetry } from "@/components/account/order-payment-retry";

export default async function AccountOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=/account/orders/${id}`);

  const order = await getOrderDetailForUser(user.id, id);
  if (!order) notFound();

  const canCancel = ["requires_payment", "failed", "processing"].includes(order.paymentStatus);
  const canPay =
    ["requires_payment", "failed"].includes(order.paymentStatus) && order.method !== "bank";

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-jnl-muted">Order {order.number}</p>
          <h2 className="text-xl font-semibold">${(order.totalCents / 100).toFixed(2)}</h2>
          <p className="text-sm text-jnl-muted">
            Placed {order.createdAt.toLocaleDateString("en-CA")} · {order.lines.length} item
            {order.lines.length === 1 ? "" : "s"}
          </p>
        </div>
        <OrderStatusBadges paymentStatus={order.paymentStatus} fulfillmentStatus={order.fulfillmentStatus} />
      </div>

      {order.paymentStatus === "failed" && order.lastPaymentError && (
        <p role="alert" className="rounded-md border border-jnl-line p-4 text-sm text-destructive">
          {order.lastPaymentError}
        </p>
      )}

      {order.method === "bank" && order.paymentStatus === "requires_payment" && (
        <p className="rounded-md border border-jnl-line bg-jnl-navy/5 p-4 text-sm">
          We&apos;ll follow up by email with an invoice for this order — no online payment is needed
          right now.
        </p>
      )}

      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <h3 className="font-semibold">Items</h3>
          <div className="mt-2 rounded-lg border border-jnl-line p-4">
            {order.lines.map((line) => (
              <div key={line.id} className="flex justify-between py-1 text-sm">
                <span>
                  {line.name} × {line.qty}
                </span>
                <span>${(line.lineCents / 100).toFixed(2)}</span>
              </div>
            ))}
            <div className="mt-3 flex justify-between border-t border-jnl-line pt-3 text-sm">
              <span>Subtotal</span>
              <span>${(order.subtotalCents / 100).toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span>Shipping{order.shippingLabel ? ` · ${order.shippingLabel}` : ""}</span>
              <span>{order.shippingCents ? `$${(order.shippingCents / 100).toFixed(2)}` : "Free"}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span>{order.taxLabel || "Tax"}</span>
              <span>${(order.taxCents / 100).toFixed(2)}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-jnl-line pt-2 font-semibold">
              <span>Total</span>
              <span>${(order.totalCents / 100).toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div>
          <h3 className="font-semibold">Delivery</h3>
          <div className="mt-2 rounded-lg border border-jnl-line p-4 text-sm">
            <p>{order.shippingAddress.name}</p>
            <p>{order.shippingAddress.street}</p>
            <p>
              {order.shippingAddress.city}, {order.shippingAddress.province}{" "}
              {order.shippingAddress.postalCode}
            </p>
            {order.estimateDeliveryAt && (
              <p className="mt-2 text-jnl-muted">Estimated delivery {order.estimateDeliveryAt}</p>
            )}
            {order.shipment ? (
              <div className="mt-3 rounded-md border border-jnl-line p-3">
                <p className="font-medium">{order.shipment.carrier || "Carrier"}</p>
                <p className="font-mono text-xs">{order.shipment.trackingNumber}</p>
                {order.shipment.trackingUrl && (
                  <a
                    href={order.shipment.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-jnl-accent"
                  >
                    Track with the carrier
                  </a>
                )}
              </div>
            ) : (
              <p className="mt-3 text-jnl-muted">Tracking appears here once your order ships.</p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            {order.invoiceId && (
              <a
                href={`/api/invoices/${order.invoiceId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-jnl-accent"
              >
                Download invoice
              </a>
            )}
            {canCancel && <CancelOrderButton orderId={order.id} />}
          </div>

          {canPay && (
            <div className="mt-4">
              <OrderPaymentRetry orderId={order.id} />
            </div>
          )}
        </div>
      </div>

      <div>
        <h3 className="font-semibold">Timeline</h3>
        <ol className="mt-2 space-y-3 border-l border-jnl-line pl-4">
          {order.events.map((event) => (
            <li key={event.id} className="text-sm">
              <p className="font-medium">{event.label}</p>
              <p className="text-jnl-muted">
                {event.at.toLocaleString("en-CA")}
                {event.actor ? ` · ${event.actor}` : ""}
              </p>
              {event.note && <p className="text-jnl-muted">{event.note}</p>}
            </li>
          ))}
        </ol>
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
git add "app/account/orders/[id]/page.tsx"
git commit -m "Add order detail page"
```

---

### Task 15: Invoices page

**Files:**
- Create: `app/account/invoices/page.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal/auth";
import { getInvoicesForUser } from "@/lib/dal/invoices";

export default async function AccountInvoicesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/account/invoices");

  const invoices = await getInvoicesForUser(user.id);

  if (invoices.length === 0) {
    return (
      <div className="rounded-lg border border-jnl-line p-12 text-center">
        <p className="text-lg font-semibold">No invoices yet</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-jnl-line">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-jnl-line text-left text-jnl-muted">
            <th className="p-3">Invoice</th>
            <th className="p-3">Date</th>
            <th className="p-3">Total</th>
            <th className="p-3">Payment</th>
            <th className="p-3"></th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => (
            <tr key={invoice.id} className="border-b border-jnl-line last:border-0">
              <td className="p-3">
                <p className="font-medium">{invoice.number}</p>
                {invoice.orderNumber && <p className="text-jnl-muted">Order {invoice.orderNumber}</p>}
              </td>
              <td className="p-3">{invoice.date.toLocaleDateString("en-CA")}</td>
              <td className="p-3">${(invoice.totalCents / 100).toFixed(2)}</td>
              <td className="p-3 capitalize">{invoice.paymentStatus}</td>
              <td className="p-3">
                <a
                  href={`/api/invoices/${invoice.id}`}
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
git add app/account/invoices/page.tsx
git commit -m "Add invoices page"
```

---

### Task 16: Notifications page

**Files:**
- Create: `components/account/mark-notifications-read-button.tsx`
- Create: `app/account/notifications/page.tsx`

- [ ] **Step 1: Write `components/account/mark-notifications-read-button.tsx`**

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function MarkNotificationsReadButton() {
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);

  async function handleClick() {
    setIsSaving(true);
    await fetch("/api/me/notifications/read", { method: "POST" });
    setIsSaving(false);
    router.refresh();
  }

  return (
    <Button type="button" variant="outline" size="sm" disabled={isSaving} onClick={handleClick}>
      {isSaving ? "Marking..." : "Mark all as read"}
    </Button>
  );
}
```

- [ ] **Step 2: Write `app/account/notifications/page.tsx`**

```tsx
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal/auth";
import { getNotificationsForUser } from "@/lib/dal/notifications";
import { MarkNotificationsReadButton } from "@/components/account/mark-notifications-read-button";

export default async function AccountNotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/account/notifications");

  const notifications = await getNotificationsForUser(user.id);

  if (notifications.length === 0) {
    return (
      <div className="rounded-lg border border-jnl-line p-12 text-center">
        <p className="text-lg font-semibold">No notifications yet</p>
      </div>
    );
  }

  return (
    <div>
      <div className="space-y-2">
        {notifications.map((notification) => (
          <div
            key={notification.id}
            className={`rounded-lg border p-4 text-sm ${
              notification.read ? "border-jnl-line" : "border-jnl-accent bg-jnl-accent/5"
            }`}
          >
            <div className="flex items-center justify-between gap-4">
              <p className="font-semibold">{notification.title}</p>
              <p className="whitespace-nowrap text-jnl-muted">
                {notification.createdAt.toLocaleDateString("en-CA")}
              </p>
            </div>
            <p className="mt-1 text-jnl-muted">{notification.body}</p>
          </div>
        ))}
      </div>
      <div className="mt-4">
        <MarkNotificationsReadButton />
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
git add components/account/mark-notifications-read-button.tsx app/account/notifications/page.tsx
git commit -m "Add notifications page"
```

---

### Task 17: Profile page

**Files:**
- Create: `components/account/profile-form.tsx`
- Create: `components/account/password-form.tsx`
- Create: `app/account/profile/page.tsx`

- [ ] **Step 1: Write `components/account/profile-form.tsx`**

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function ProfileForm({
  defaultName,
  defaultPhone,
}: {
  defaultName: string;
  defaultPhone: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(defaultName);
  const [phone, setPhone] = useState(defaultPhone);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    setSaved(false);
    const res = await fetch("/api/me/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone }),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not save your profile");
      return;
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-md space-y-4 rounded-lg border border-jnl-line p-6">
      <h3 className="font-semibold">Profile</h3>
      <label className="block text-sm">
        Name
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>
      <label className="block text-sm">
        Phone
        <input
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {saved && <p className="text-sm text-jnl-muted">Saved.</p>}
      <Button type="submit" disabled={isSaving}>
        {isSaving ? "Saving..." : "Save profile"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 2: Write `components/account/password-form.tsx`**

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function PasswordForm() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    const res = await fetch("/api/auth/password", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setIsSaving(false);
      setError(data?.error ?? "Could not update your password");
      return;
    }
    // Changing password bumps tokenVersion server-side, which invalidates
    // the current session too -- signing out here keeps the client in sync
    // with that, matching legacy's "please sign in again" flow exactly.
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-8 max-w-md space-y-4 rounded-lg border border-jnl-line p-6"
    >
      <h3 className="font-semibold">Change password</h3>
      <label className="block text-sm">
        Current password
        <input
          type="password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>
      <label className="block text-sm">
        New password (8+ characters)
        <input
          type="password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSaving}>
        {isSaving ? "Updating..." : "Update password"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 3: Write `app/account/profile/page.tsx`**

```tsx
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal/auth";
import { ProfileForm } from "@/components/account/profile-form";
import { PasswordForm } from "@/components/account/password-form";

export default async function AccountProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/account/profile");

  return (
    <div>
      <ProfileForm defaultName={user.name} defaultPhone={user.phone} />
      <PasswordForm />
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
git add components/account/profile-form.tsx components/account/password-form.tsx app/account/profile/page.tsx
git commit -m "Add profile page with profile and password forms"
```

---

### Task 18: Retire the Payments-phase stand-in order page

**Files:**
- Delete: `app/order/[id]/page.tsx`
- Modify: `app/checkout/page.tsx`

The Payments plan built `app/order/[id]/page.tsx` explicitly as "just enough to prove the flow works — full dashboard treatment is Customer Dashboard phase's job." That job is now done by `/account/orders/[id]`, so the stand-in page is deleted and checkout's post-payment redirect is updated to point at the real dashboard route.

- [ ] **Step 1: Delete the stand-in page**

```bash
git rm "app/order/[id]/page.tsx"
```

- [ ] **Step 2: Update the checkout page's redirect target**

In `app/checkout/page.tsx`, there are two `router.push` calls pointing at `/order/${...}`. Change both to `/account/orders/${...}`:

```typescript
    if (data.mode === "pay_later") {
      useCartStore.getState().clear();
      router.push(`/account/orders/${data.order.id}`);
      return;
    }
```

```typescript
      const res = await fetch(`/api/checkout/${order.id}/sync`, { method: "POST" });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.order?.paymentStatus === "paid") {
        useCartStore.getState().clear();
      }
      router.push(`/account/orders/${order.id}`);
      return;
```

- [ ] **Step 3: Verify**

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all three succeed with no errors. The build's route list should no longer include `/order/[id]`.

- [ ] **Step 4: Commit**

```bash
git add app/checkout/page.tsx
git commit -m "Point checkout's post-payment redirect at the account dashboard"
```

---

### Task 19: Final verification against the spec

No new files — this task re-verifies everything built in Tasks 1–18 together, end to end.

- [ ] **Step 1: Full suite**

```bash
npx vitest run
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all four succeed with no errors. The build's route list should include `/account`, `/account/orders/[id]`, `/account/invoices`, `/account/notifications`, `/account/profile`, and should **not** include `/order/[id]`.

- [ ] **Step 2: End-to-end dashboard flow**

```bash
docker compose up -d --wait
npx prisma db seed
npm run dev &
sleep 2

EMAIL="account-e2e-$RANDOM@example.com"
curl -s -D /tmp/account-e2e-headers.txt -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d "{\"name\":\"E2E Account\",\"email\":\"$EMAIL\",\"password\":\"whatever12345\"}" -o /dev/null
COOKIE=$(grep -i '^set-cookie' /tmp/account-e2e-headers.txt | sed 's/.*jnl_session=\([^;]*\).*/\1/' | tr -d '\r')
PRODUCT_ID=$(node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.product.findFirst({ where: { active: true } }).then((p) => { console.log(p.id); return prisma.\$disconnect(); });
")

echo "=== place a card order ==="
RESP=$(curl -s -X POST http://localhost:3000/api/checkout \
  -H "Content-Type: application/json" -H "Cookie: jnl_session=$COOKIE" -H "Idempotency-Key: account-e2e-1" \
  -d "{\"items\":[{\"id\":\"$PRODUCT_ID\",\"qty\":1}],\"postalCode\":\"M5V 3L9\",\"province\":\"ON\",\"method\":\"standard\",\"paymentMethod\":\"card\",\"contact\":{\"name\":\"Jane\",\"email\":\"$EMAIL\",\"phone\":\"+1 416 555 0134\"},\"address\":{\"street\":\"1 Main St\",\"city\":\"Toronto\"}}")
ORDER_ID=$(node -e "console.log(JSON.parse(process.argv[1]).order.id)" "$RESP")
INTENT_ID=$(node -e "console.log(JSON.parse(process.argv[1]).paymentIntentId)" "$RESP")

echo "=== order list shows the order ==="
curl -s "http://localhost:3000/account" -H "Cookie: jnl_session=$COOKIE" | grep -o "JNL-[0-9-]*" | head -1

echo "=== order detail page renders ==="
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3000/account/orders/$ORDER_ID" -H "Cookie: jnl_session=$COOKIE"

echo "=== confirm and sync the payment ==="
curl -s -X POST http://localhost:3000/api/payments/sandbox/confirm -H "Content-Type: application/json" -H "Cookie: jnl_session=$COOKIE" -d "{\"paymentIntentId\":\"$INTENT_ID\",\"outcome\":\"succeed\"}" > /dev/null
curl -s -X POST "http://localhost:3000/api/checkout/$ORDER_ID/sync" -H "Cookie: jnl_session=$COOKIE" > /dev/null

echo "=== order detail now shows Paid ==="
curl -s "http://localhost:3000/account/orders/$ORDER_ID" -H "Cookie: jnl_session=$COOKIE" | grep -o "Paid"

echo "=== a 'Payment received' notification was created ==="
curl -s "http://localhost:3000/account/notifications" -H "Cookie: jnl_session=$COOKIE" | grep -o "Payment received"

echo "=== a different user does not see this order ==="
EMAIL2="account-e2e-other-$RANDOM@example.com"
curl -s -D /tmp/account-e2e-headers2.txt -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d "{\"name\":\"E2E Other\",\"email\":\"$EMAIL2\",\"password\":\"whatever12345\"}" -o /dev/null
COOKIE2=$(grep -i '^set-cookie' /tmp/account-e2e-headers2.txt | sed 's/.*jnl_session=\([^;]*\).*/\1/' | tr -d '\r')
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3000/account/orders/$ORDER_ID" -H "Cookie: jnl_session=$COOKIE2"

kill %1
```

Expected: the order number appears in the list; the detail page returns `200`; after confirm+sync, the detail page's HTML contains "Paid"; the notifications page's HTML contains "Payment received"; the second user's request to the first user's order detail returns `404`.

- [ ] **Step 3: Profile and password flow**

```bash
npm run dev &
sleep 2

EMAIL="account-e2e-profile-$RANDOM@example.com"
curl -s -D /tmp/account-e2e-headers3.txt -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d "{\"name\":\"Profile Flow\",\"email\":\"$EMAIL\",\"password\":\"whatever12345\"}" -o /dev/null
COOKIE=$(grep -i '^set-cookie' /tmp/account-e2e-headers3.txt | sed 's/.*jnl_session=\([^;]*\).*/\1/' | tr -d '\r')

echo "=== update profile ==="
curl -s -X PATCH http://localhost:3000/api/me/profile -H "Content-Type: application/json" -H "Cookie: jnl_session=$COOKIE" -d '{"name":"Updated Name"}'

echo "=== change password ==="
curl -s -X PATCH http://localhost:3000/api/auth/password -H "Content-Type: application/json" -H "Cookie: jnl_session=$COOKIE" -d '{"currentPassword":"whatever12345","newPassword":"newpassword456"}'

echo "=== old session cookie is now invalid -- account page should redirect ==="
curl -s -o /dev/null -w "%{http_code} -> %{redirect_url}\n" "http://localhost:3000/account" -H "Cookie: jnl_session=$COOKIE"

kill %1
```

Expected: the profile update returns `{"user":{...,"name":"Updated Name",...}}`; the password change returns `{"ok":true}`; the subsequent `/account` request with the now-stale cookie redirects to `/login` (tokenVersion bump invalidated the session, proving the password-change-signs-out behavior is enforced server-side, not just client-side).

- [ ] **Step 4: Confirm every spec requirement this plan covers has a corresponding implementation**

Re-read `docs/superpowers/specs/2026-12-02-customer-account-dashboard-design.md`:
- ✅ Server-component routing per section, not a client tab switcher — Tasks 11–17.
- ✅ Order list, unpaginated, newest first — Task 12.
- ✅ Order detail: items/totals, delivery address, estimated delivery, tracking (empty-but-correct), timeline, invoice download link, cancel button, pay/retry panel reusing existing payment components, pay-later messaging — Task 14.
- ✅ Invoices list + PDF download (ownership-checked, empty-but-correct) — Tasks 9, 15.
- ✅ Notifications list + mark-all-read, with the exact two legacy trigger points wired to already-shipped functions — Tasks 5, 6, 8, 16.
- ✅ Profile name/phone update (partial, independent fields) — Task 7, 17.
- ✅ Password change UI reusing the already-built route, with the sign-out-after-success behavior verified against legacy's exact frontend flow — Task 17, verified live in Step 3 above.
- ✅ No address book, no saved-card UI — neither appears anywhere in this plan.
- ✅ Migration of the Payments-phase stand-in order page — Task 18.

No gaps found within this plan's scope. Deferred to Admin Dashboard phase, not built here: anything that creates `Invoice`, `Shipment`, or `TrackingEvent` rows, or sets `estimateDeliveryAt`; shipment-status notifications.

No commit for this task — it only confirms prior commits are correct. If any check fails, go back to the relevant task and fix it before considering this phase complete.
