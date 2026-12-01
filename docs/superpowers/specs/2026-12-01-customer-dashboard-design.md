# Customer Account Dashboard — Design Spec

## Context

Phase 6 of the migration. The customer-facing account area: order history,
order detail/tracking, invoices, saved cards, notifications, and profile
editing. Depends on Auth (session) and Checkout & Payments (orders,
invoices, payment methods, state machines — this phase only reads/displays
what that phase creates, plus the saved-cards management UI which calls
routes that phase already defines).

## Routing

Legacy renders all 5 sections as client-side tabs on one `#/account` page,
caching orders/invoices/cards once per session (notifications re-fetched
every tab-open). This becomes real nested routes, each an `async` server
component fetching fresh on load — fits the "page fetches its own initial
data" architecture better and eliminates legacy's stale-until-reload cache
problem:

| Path | Content |
|---|---|
| `/account` | Orders & tracking (default/landing section) |
| `/account/invoices` | Invoices |
| `/account/cards` | Saved payment methods |
| `/account/profile` | Profile + password change |
| `/account/notifications` | Notifications |

A shared sticky sub-nav (same 5 labels as legacy: "Orders & tracking",
"Invoices", "Payment methods", "Profile", "Notifications") lives in a
`/account` layout, using Next's `<Link>` so each is a real navigable route
rather than in-memory tab state. All five require a signed-in customer
(`requireCustomer()`); signed-out access redirects to
`/login?callbackUrl=<path>`.

## Order history (`/account`)

List of the signed-in customer's orders, newest first, no pagination
(matches legacy — not expected to need it at this scale). Each row: order
number, date, item count, payment-status badge, fulfillment-status badge,
total — links to the order detail page.

## Order detail (`/account/orders/[id]`)

Ownership-checked: a mismatched or nonexistent order id returns an
identical generic 404, never revealing whether the order exists but
belongs to someone else — matches legacy exactly.

- Header: order number, total, date, item count, both status badges; a
  payment-failed alert banner if `lastPaymentError` is set; an estimated-
  delivery line (explicitly labeled "an estimate, not carrier-confirmed")
  if set.
- Items/totals column: line items, subtotal, discount (if any), shipping
  (amount or "Free"), tax, total, and a "Refunded {amount}" line if any
  refunds exist.
- Delivery column: shipping address; a tracking card shown once a tracking
  number exists, with carrier/tracking number/track-with-carrier link.
  **Fixed**: the "Shipment entered by our team" vs. "Shipment updates from
  the carrier" label is derived from the **most recent tracking event's**
  own `source` field, not a static shipment-level field — legacy hardcoded
  the shipment-level field to `'admin'` at creation with no code path to
  ever update it, so the carrier-sourced label was unreachable even when
  real carrier events existed. This fix makes the label actually reflect
  reality once the (optional, env-var-gated) carrier webhook integration is
  configured.
- Timeline: merges `OrderEvent` and the shipment's tracking events into one
  chronological list — order-placed, payment transitions, fulfillment
  transitions, invoice-issued, manually-entered tracking notes, and real
  carrier events, each with its human label (from the same
  `PAYMENT_LABEL`/`FULFILLMENT_LABEL` maps the Checkout phase defines).
- Actions: invoice download (if `invoiceId` is set); retry-payment (if
  `requires_payment`/`failed`, reusing the Checkout phase's retry flow —
  embedded card element in Stripe mode, one-click sandbox confirm in
  sandbox mode); cancel-order (if cancellable, with a confirm step).

## Invoices (`/account/invoices`)

List (newest first, no pagination): invoice/credit-note number, "Order
{number}" or "Issued by JNL" (for an order-less admin-entered invoice),
date, total, payment-status badge, PDF download button. Credit notes appear
in the same list — same minimal visual distinction as legacy (number prefix
only, no separate badge), since the badge-based type distinction legacy
reserves for the admin view isn't part of this customer-facing list either.

**`GET /api/invoices/:id/pdf`**: strict ownership check
(`invoice.userId === session.userId`), generic 404 on any mismatch — never
reveals existence of another customer's invoice. Headers:
`Content-Type: application/pdf`, `Cache-Control: private, no-store`. PDFs
are stored outside any statically-served directory; this route is the only
path to one.

## Saved payment methods (`/account/cards`)

List: brand + last4, expiry, "default" tag, "Make default"/"Remove"
buttons. "+ Add a card" opens an inline form — Stripe Elements card field
in live mode, a one-click simulated save in sandbox mode. All backed by the
`/api/payments/methods*` routes already specced in the Checkout & Payments
phase (list/add/set-default/remove, max 10 per customer, never storing raw
card data). Trust copy: "Cards are stored with Stripe. We only keep the
brand, last 4 digits and expiry." (or the test-mode equivalent).

## Notifications (`/account/notifications`)

List (newest first, capped at the 100 most recent, matching the
`Notification` model's expected usage): title, body, date, unread visual
treatment. "Mark all as read" button — bulk-only, matching legacy (no
per-notification read toggle, no delete). Triggered by: payment received,
payment failed, refund issued/updated, fulfillment status changes (with the
tracking number in the message when newly shipped), and carrier webhook
updates if configured — same trigger list as legacy's `notify()` call
sites, built as part of the Checkout & Payments phase's webhook/fulfillment
logic and just displayed here.

## Profile (`/account/profile`)

- **Profile fields**: Name, Phone — both editable via
  `PATCH /api/me/profile`. Email shown but disabled/read-only (no
  email-change flow exists, matching legacy).
- **Fixed**: the profile-update response now includes `phone` in the
  returned user/session payload. Legacy's equivalent response shape
  (`userOut()`) omits `phone` entirely, so although the field is correctly
  persisted server-side, the client never gets it back — meaning a
  saved phone number silently reverts to blank on the next page load or
  re-login, with the UI only ever "looking" correct because of an
  uncontrolled form field holding onto whatever was just typed. The fixed
  response shape makes the save actually durable from the user's
  perspective, with no change to what's stored or how it's validated
  (`name` ≤100 chars if provided and truthy; `phone` ≤40 chars, explicit
  empty string allowed to clear it).
- **Password change** (same page, separate section): current password
  required and re-verified; new password ≥8 chars; reuses the Auth phase's
  `PATCH /api/auth/password` route, which bumps `tokenVersion` and
  invalidates other sessions. On success, the UI signs the user out and
  redirects to `/login` with a "password updated, please sign in again"
  message — matches legacy's forced-re-login behavior exactly.

## Empty states (ported exactly)

| Section | Copy |
|---|---|
| Orders | "No orders yet" / "Your orders and tracking will appear here." + "Start shopping" → `/shop` |
| Invoices | "No invoices yet" / "Invoices for your orders and any invoice JNL issues to your account appear here." |
| Saved cards | "No saved cards yet." (inline, not a dedicated empty-state card — the "Add a card" action stays visible regardless) |
| Notifications | "No notifications" / "Order and payment updates will appear here." |

## Out of scope (later phases)

- Admin-side order/invoice/payment/refund management — Admin Dashboard phase.
- Checkout flow itself, Stripe mechanics, state machines — Checkout & Payments phase (already specced; this phase only displays their results).

## Testing

Vitest coverage for the ownership checks (invoice/order access control —
these guard real customer data, worth explicit regression tests) and the
timeline-merging/sorting logic.
