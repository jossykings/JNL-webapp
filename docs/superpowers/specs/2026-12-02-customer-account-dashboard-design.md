# Customer Account Dashboard — Design Spec

## Context

Phase 6 of the migration. Ports legacy's customer-facing account area —
order history, order detail with tracking/timeline/payment actions,
invoices, notifications, and profile/password management — behaviorally
identical to legacy, minus saved cards (cut from the Payments phase per
an earlier explicit decision) and minus anything legacy never actually
built (an address book field exists in both legacy and the Foundation
schema but is never read or written anywhere, so it isn't ported).

Depends on: Auth (customer sessions; `PATCH /api/auth/password` already
exists and just needs a UI here), Shop & Cart, and Checkout & Payments
(the `Order`/`OrderLine`/`OrderEvent` models, the order/payment state
machine, `markOrderPaid()`, `processPaymentEvent()`, and the
`SandboxPaymentPanel`/`StripePaymentPanel` components, all reused as-is
rather than rebuilt).

No schema changes. `Invoice`, `Notification`, `Shipment`, `TrackingEvent`
already exist in the Foundation schema; this phase is the first to read
from `Notification` and write to it (two new trigger points, see below),
and the first to read from `Invoice`/`Shipment`/`TrackingEvent` (nothing
writes to those three yet — that's Admin Dashboard phase's job). The
`Address` model and `User.addresses`/`user.addresses` field in legacy
stay completely unused; confirmed by reading `legacy/server.js` end to
end that nothing ever populates or reads it beyond initializing an empty
array at registration.

## Architecture

Per the project's server-component-first convention (already used for
Shop/Cart/Checkout), this is **not** a client-side tab switcher like
legacy's single-page app. Each section is its own route under
`/account`, a server component fetching its own initial data through a
DAL function; interactive pieces are client components calling `/api/*`
routes.

```
app/account/
  layout.tsx            -- section nav (Orders / Invoices / Notifications / Profile), mirrors app/shop/layout.tsx
  page.tsx               -- order history list (the default landing page)
  orders/[id]/page.tsx   -- order detail
  invoices/page.tsx
  notifications/page.tsx
  profile/page.tsx
```

`middleware.ts` already protects `/account/*`, redirecting signed-out
visitors to `/login?callbackUrl=...` — no changes needed there.

## Orders — list

`/account` (server component). Calls a new `getOrdersForUser(userId)` DAL
function: every order belonging to the signed-in customer, newest first,
**unpaginated** — matches legacy exactly (it doesn't paginate either;
this isn't a documented bug, so no pagination is invented here). Each
row: order number, placed date, item count, payment/fulfillment status
badges (`PAYMENT_LABEL`/`FULFILLMENT_LABEL`, already built), total,
links to `/account/orders/[id]`.

Empty state: "No orders yet" + a link to `/shop`.

## Orders — detail

`/account/orders/[id]` (server component; **ownership-checked** — 404,
not just "not found," if the order belongs to a different user, same
discipline as every other order-scoped route built in Checkout &
Payments).

- Header: order number, total, placed date, item count, payment/
  fulfillment badges.
- `lastPaymentError` shown inline when `paymentStatus === "failed"`
  (the Payments phase already built this display on a simpler
  `app/order/[id]/page.tsx`; this route **replaces** that page as the
  dashboard's proper order-detail view — see Migration note below).
- Items table: name, qty, SKU, line total; then subtotal, shipping
  (labelled with the method, "Free" if zero), tax (labelled), total
  rows. No discount row — `discountCents`/`discountCode` exist on the
  schema but nothing in this entire migration ever sets them (confirmed
  dead in legacy too), so there is nothing to display. No refund line —
  refunds are cut.
- Delivery: the order's snapshotted `shippingAddress` (name/street/city/
  province/postal code). An estimated-delivery line if
  `estimateDeliveryAt` is set (nothing sets it yet; the display logic is
  still correct and complete). A tracking card if a `Shipment` row
  exists (carrier, tracking number, tracking URL if present), else
  "Tracking appears here once your order ships" (nothing creates
  `Shipment` rows yet either — same empty-but-correct category).
- **Timeline**: `OrderEvent` rows merged with `Shipment.trackingEvents`
  (if any), sorted chronologically by `at`. Currently this only ever
  shows `OrderEvent` entries in practice, since no `Shipment` exists yet
  — the merge logic is still written now so nothing needs touching once
  Admin Dashboard starts creating shipments.
- **Actions**, exactly matching legacy's conditions (`legacy/public/
  app.js`'s `orderHTML()`):
  - `canDownloadInvoice` (`!!order.invoiceId`) → a "Download invoice"
    link to `GET /api/invoices/[id]`.
  - `paymentStatus` in `requires_payment`/`failed`/`processing` →
    "Cancel order" button, calling the existing
    `POST /api/checkout/[id]/cancel`.
  - `paymentStatus` in `requires_payment`/`failed` → render
    `SandboxPaymentPanel` or `StripePaymentPanel` (whichever the order's
    `PaymentIntent.sandbox` flag says was actually used), fed a fresh
    intent from the existing `POST /api/checkout/[id]/retry`. There is
    no separate "Retry payment" button distinct from "Pay" — in this
    architecture retrying **is** re-rendering the same payment panel
    with a new intent, so one action covers both the first attempt and
    any retry.
- A `bank`-method order with `paymentStatus === "requires_payment"`
  shows the pay-later message already built in the Payments phase
  ("We'll follow up by email with an invoice for this order"), with
  none of the above payment actions (nothing to pay, nothing to retry).

**Migration note**: `app/order/[id]/page.tsx` (built in the Payments
phase as a minimal stand-in, explicitly scoped there as "just enough to
prove the flow works — full dashboard treatment is Customer Dashboard
phase's job") is deleted. The checkout page's post-payment redirect
(`router.push('/order/' + id)`) is updated to point at
`/account/orders/[id]` instead.

## Invoices

`/account/invoices` (server component). New `getInvoicesForUser(userId)`
DAL function: list of the customer's `Invoice` rows, newest first —
number, date, linked order number (when `source === "order"`), total,
payment status, a "PDF" link to `GET /api/invoices/[id]`. Both
`invoice` and `credit_note` types are rendered correctly (a type label),
though credit notes will never actually appear in this migration since
refunds are cut — this isn't speculative scope, it's just not special-
casing away a schema value that legitimately exists.

Empty state: "No invoices yet."

**`GET /api/invoices/[id]`**: ownership-checked (404) *before* touching
disk, matching legacy's exact precaution in `sendInvoice()`. Streams the
file referenced by `Invoice.file` with `Content-Type: application/pdf`,
`Cache-Control: private, no-store`, `Content-Disposition: inline`. Since
nothing creates `Invoice` rows or PDF files anywhere in this migration
yet, every request to this route 404s today ("Invoice not found") — not
a bug, just unpopulated until Admin Dashboard phase starts writing rows.

## Notifications

`/account/notifications` (server component). New
`getNotificationsForUser(userId)` DAL function: the customer's
`Notification` rows, newest first, unread ones visually distinguished,
with a "Mark all as read" button (client component,
`POST /api/me/notifications/read`, matching legacy exactly: marks every
notification read, not just the ones currently displayed).

Empty state: "No notifications yet."

**Triggers** — the exact two legacy call sites in
`legacy/lib/webhooks.js`, no more (legacy does **not** notify on
cancellation; confirmed by reading the full `processEvent` switch, not
assumed):

- `markOrderPaid()` in `lib/orders/create.ts` (already called by both
  `POST /api/checkout/[id]/sync` and the real Stripe webhook handler)
  additionally creates a `Notification`: title `"Payment received"`,
  body `` `We received your payment for order ${order.number}.` ``.
- `processPaymentEvent()`'s `payment_intent.payment_failed` case in
  `lib/payments/events.ts` additionally creates one: title
  `"Payment failed"`, body
  `` `We could not process the payment for order ${order.number}. You can try again with another card.` ``.

Both are side effects on already-shipped functions — no new trigger
surface, no new webhook handling.

## Profile

`/account/profile` (server component for initial data; two client-
component forms).

- **Profile form**: name and phone, editable; email shown read-only
  (never user-editable anywhere in this migration, matching legacy).
  Submits to a new `PATCH /api/me/profile` route — `name` ≤100 chars,
  `phone` ≤40 chars (legacy's exact limits), both optional
  independently (legacy allows updating just one field).
- **Change password form**: current password + new password (8+
  chars) — calls the **already-built**
  `PATCH /api/auth/password` route from the Auth phase. This phase adds
  only the missing UI; no backend changes.

No address book (confirmed dead in legacy, see Context). No payment-
methods UI (cut from Payments phase).

## Testing

Vitest coverage for: `getOrdersForUser`/`getInvoicesForUser`/
`getNotificationsForUser` DAL functions (ownership scoping — a user
never sees another user's rows), the `PATCH /api/me/profile` route's
partial-update behavior (updating just `name` leaves `phone` untouched
and vice versa), and the two new notification-creation side effects on
`markOrderPaid()` and `processPaymentEvent()`'s `payment_failed` case
(a notification row is created with the right title/body/orderId, and
exactly once per event — reusing the existing replay-protection/
idempotency guarantees already proven in `lib/payments/events.test.ts`).

## Out of scope

- Saved-card management — cut from the Payments phase; not revisited
  here.
- An address book — never built in legacy; not invented here.
- Anything that *creates* `Invoice`, `Shipment`, or `TrackingEvent`
  rows, or sets `estimateDeliveryAt` — all Admin Dashboard phase's job.
  This phase only reads and displays them correctly once they exist.
- Shipment-status / order-status-update notifications (e.g. "shipped,"
  "delivered") — legacy triggers these from admin actions that don't
  exist yet; Admin Dashboard phase's job when it adds them.
