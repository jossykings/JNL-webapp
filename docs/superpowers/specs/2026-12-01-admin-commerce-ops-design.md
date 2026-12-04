# Admin Dashboard — Commerce Operations — Design Spec

## Context

Phase 7a of the migration. Covers 5 of the admin dashboard's tabs: **Sales**
(merged with the legacy Stats tab, per approved decision — see below),
**Products**, **Orders**, **Invoices**, **Payments**, and **Quotes**. A
companion spec (phase 7b, Admin Platform & Settings) covers the remaining
tabs: Messages, Projects, Staff, Customers, Settings, Audit.

Depends on every prior phase: Auth (staff sessions, `requireStaff()`),
Shop & Cart (`Product`), Checkout & Payments (`Order`, `Payment`,
`Invoice`, state machines), Public Marketing Pages (`Quote`).

**Amended 2026-12-03, per your explicit decision:** refunds are cut from
this phase too, the same way they were cut from Checkout & Payments —
not deferred, just not built. The original spec (written 2026-12-01,
before that cut) assumed an `applyRefund()` domain function from the
Payments phase and built a `super`-only Orders-tab refund action plus
automatic credit-note generation on top of it. Neither ever gets built
here. See the Orders, Invoices, and Payments tab sections below for what
actually ships instead.

## Access model (applies to every route below)

Two staff roles, reusing the Auth phase's `requireStaff(role)`:
`requireStaff('admin')` accepts both `admin` and `super`;
`requireStaff('super')` accepts only `super`. Verified directly per-route
(not inferred from which tabs the nav shows) — matches legacy's actual
gating exactly, confirmed route-by-route in the research rather than
assumed from the front-end tab list.

| Tab | Role required |
|---|---|
| Sales (+ page views) | `admin` |
| Products | `admin` |
| Orders (view, fulfillment, tracking) | `admin` |
| Invoices | `admin` |
| Payments | `admin` |
| Quotes | `admin` |

## Sales tab (merged with legacy's Stats tab)

**Why merged**: legacy's separate Stats tab showed 4 numbers (orders,
quotes, customers, paid revenue) that are a strict subset of what Sales
already computes, plus one genuinely distinct thing — a page-view hit
counter. Per your decision, Stats is dropped as its own tab; the page-view
list becomes a small panel inside Sales. No functionality is lost.

**Date range**: chips for 7/30/90/180/365 days and "All time", plus a
custom from/to date pair — same ranges as legacy.

**KPIs** (computed server-side, date-range-scoped unless noted):
Orders, Gross revenue, Collected (paid), Outstanding (unpaid), Units sold,
Average order value, Distinct customers (by email/name heuristic), Units
left in stock (current snapshot, not range-scoped), Stock value left
(current snapshot).

**Breakdowns**: orders by payment status, orders by delivery method, a
per-product sold-vs-current-stock table, a revenue-over-time bar chart
(bucket width scales with range span: daily for ≤45 days, weekly for
≤320 days, monthly beyond that), and a "latest orders in period" list
(10 most recent).

**Page views panel** (the one feature carried over from Stats): a simple
sorted list of path → hit count, sourced from `Settings.views` (the `Json`
field already in the schema, written by the Marketing Pages phase's
`/api/track` route). No time-series — legacy's version is a lifetime
counter per path, capped at 200 distinct paths, and that's what's ported.

**CSV export**: one row per order line item within the selected range —
Order ID, Date, Customer, Email, Phone, Method, Paid, Status, Product, Qty,
Unit price, Line total, Order total — followed by a summary block
(totals/averages/status breakdown). Dollar-formatted, matching legacy's
existing CSV shape exactly (this report predates the cents-based data model
internally and legacy keeps it dollar-based for continuity — ported as-is
since it's a display/export format choice, not a bug).

**Audit**: viewing Sales or downloading the CSV is not audit-logged,
matching legacy (contrast with Orders CSV below, which is).

## Products tab

Full CRUD. **Fixed — the data-loss bug**: legacy's edit form only submits
`{id, name, price, category, icon, description, stock, image}` and the
server does a full-record replace, so every edit silently resets `sku`,
`weightKg`, and `active` to their defaults (empty SKU, zero weight,
force-reactivated) even if they'd been set some other way. The new
implementation's edit form includes all editable fields (adding SKU,
weight, and an active toggle that legacy's UI never exposed at all), and
the save endpoint updates only the fields actually submitted rather than
replacing the whole record — so editing a product can never again destroy
data it didn't intend to touch.

**Fields**: name (required), category (defaults to "General" if blank),
price (required, ≥0), icon (`<select>` from the same curated list the Shop
phase's icon-mapping table uses), description, stock (integer ≥0), SKU,
weight (kg, ≥0), active toggle, image.

**Image**: same client-side resize-to-base64-JPEG mechanism as legacy
(canvas downscale to a bounded dimension, embed as a data URL) — no object
storage/CDN introduced, since that would be new infrastructure beyond
scope. Capped at 2MB of encoded size, matching legacy's `2e6`-character
limit.

**Deleting an inactive product**: a hard delete, same as legacy — existing
orders keep their own immutable item snapshot, so deleting a product never
affects order history.

**Audit**: `products.saved` (create and edit both use this — legacy doesn't
distinguish them in the log either) and `products.deleted`.

## Orders tab

**List**: filterable by free-text search (number/id/name/email/phone),
payment status, fulfillment status, and date range; paginated (limit/
offset, same defaults as legacy: 100 per page, max 500). No refund-state
filter — nothing in this migration ever sets an order into a refund
status, so that dimension would always match zero rows.

**Detail**: the full internal order record (admin sees everything a
customer doesn't — provider ids, idempotency key, full event log), plus
the linked invoice and the last 50 order-scoped audit entries inline.

**Fulfillment update**: status `<select>` + carrier/tracking
number/tracking URL/note fields. Enforces the same transition-guard rules
and the same "tracking number required before marking shipped" rule as the
Checkout & Payments phase's state machine. Tracking URL must start with
`http(s)://`. On transition to `shipped` with no prior estimate, computes
one from the shipping label's day-range — explicitly labeled an estimate
everywhere it's shown (Customer Dashboard phase already specs this
labeling).

**Manual tracking events**: appends a free-text event (status/location/
description) to an existing shipment — requires a shipment to already
exist (i.e., a tracking number saved first). Carrier is free text (no
enumerated carrier list in legacy, none added here).

**~~Refund~~ — cut (2026-12-03 decision)**: the original spec had a
`super`-only refund action here calling an `applyRefund()` domain
function from the Payments phase. That function doesn't exist — refunds
were cut from this migration entirely. No refund action is built.

**CSV export**: respects whatever filters are currently applied. **Fixed**:
legacy's "Invoice" column always reads a field (`invoiceNumber`) that's
never actually set on the order record — it's permanently blank in every
export. The fix looks up the real invoice via the order's `invoiceId` and
exports its actual number.

**Legacy status-patch route**: the old single-field `status`/`paid` patch
endpoint (kept in legacy only for very old API clients, and dead from the
current UI's own perspective — no button calls it) is **not ported**. The
proper fulfillment-update route already covers every real transition this
phase needs; porting a bypass route whose own origin codebase doesn't use
it would just reintroduce a way to skip the state machine's guards for no
benefit.

**Audit**: `order.fulfillment_changed`, `order.tracking_added`,
`orders.exported` — all logged, matching legacy.

## Invoices tab

**List**: all invoices, type-labelled (`invoice` vs `credit_note`),
searchable by number/order number/customer name/email. In practice every
row will show type `invoice` — see Credit notes below.

**Manual invoice creation** (against a registered customer only — no
guest/unregistered invoicing, matching legacy): customer picker (the
lightweight `admin`-accessible `/api/admin/customers/options` endpoint,
deliberately not the full super-only customer report), up to 20 line items
(description/qty/unit price, each validated), issue/due dates, tax
province (rate shown inline per option), shipping fee, payment status
(unpaid/paid — "paid" is explicitly labeled as a test/manual marker, not a
real payment), notes. Server computes subtotal/tax/total from the
submitted lines using the same tax-rate table the Checkout phase uses.

**PDF download**: any `admin`-role staff can fetch any invoice (no
ownership restriction on the admin side, unlike the customer-facing
route) — `private, no-store`, streamed from the private invoice directory.

**~~Credit notes~~ — cut (2026-12-03 decision)**: the original spec had
these auto-created by the Orders tab's refund action, which doesn't
exist (see Orders tab above). No credit note is ever created by this
migration. The `InvoiceType.credit_note` enum value stays in the schema
unused, same as the other refund-related fields.

**Audit**: `invoice.created`, `invoice.downloaded`.

## Payments tab

A derived view over orders (not a separate payment-ledger UI) — every
order that has a payment intent or sits in an unpaid/failed/processing
state. Columns: order, customer, status (+ last error if any), amount,
refund summary (always "No refunds" — nothing in this migration ever
sets `refundedCents` or creates a `Refund` row, but the column stays for
schema/UI consistency rather than special-casing it away), payment-intent
id, a receipt-download button once paid.

**Receipt download**: generated fresh on every request (not pre-stored
like invoices), built from the real order + payment record, explicitly
labeled as a test/sandbox receipt when applicable. "Method" is always
"Credit / debit card" since card is the only method, matching legacy.

**Audit**: `receipt.downloaded`.

## Quotes tab

**Fixed — the broken status update**: legacy's status dropdown
(new/contacted/won/closed) calls `PATCH /api/admin/quotes/:id`, a route
that was never actually registered server-side — every status change
silently 404s and nothing is ever saved, with the dropdown visually
reverting on the next render. This phase implements that route for real:
validates the status against the same 4-value enum, persists it, and
audit-logs `quote.status_changed` (a new, specific audit action — legacy
has none for quotes at all, since the mutation never worked).

Everything else ported exactly: list (newest first, no pagination — small
expected volume), each quote's service/province/timeline/details, and a
`mailto:` "Reply with a quotation" link (no in-system email-sending for
quotes, matching legacy — replying happens in the admin's own mail client).

## Out of scope (companion spec)

Messages, Projects, Staff, Customers, Settings, Audit — Admin Platform &
Settings spec (7b).

## Testing

Vitest coverage for: the products-tab merge-not-replace fix (a regression
test is exactly how to prove the data-loss bug can't recur), the quotes
status-update route, the fixed orders-CSV invoice lookup, and the
fulfillment-update transition guards (tracking-required-before-shipped,
illegal transitions rejected).
