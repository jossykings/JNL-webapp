# Checkout & Payments — Design Spec

## Context

Phase 5 of the migration, and the largest one — ports Canadian shipping/tax
calculation, Stripe PaymentIntents + Elements, sandbox mode, webhook
handling, and the order/payment state machines, all behaviorally identical
to legacy. Depends on Auth (customer session, `callbackUrl` redirect) and
Shop & Cart (the cart being checked out).

**Amended 2026-12-02, per your explicit decision during Plan 2 scoping:**
payment at checkout is optional end-to-end, not just "sandbox vs. live
card." A customer can place an order without paying online at all (cash
on delivery / bank transfer — the `OrderMethod` enum's `cod`/`bank` values,
already in the Foundation schema), and staff follow up and invoice that
order manually outside any automated webhook trigger. Saved cards and
refund processing are both cut from this migration's scope entirely (not
deferred-with-domain-logic-only, as originally planned — just not built).
The "Saved cards" and "Refunds" sections below are kept struck through for
the historical record of what was originally scoped; see "Out of scope"
for what actually ships.

The `Order`, `OrderLine`, `OrderEvent`, `Refund`, `Shipment`,
`TrackingEvent`, `Payment`, `PaymentIntent`, `SetupIntent`, `WebhookEvent`
models, and the `PaymentStatus`/`FulfillmentStatus`/`OrderMethod` enums, are
all already in the Foundation Prisma schema (written in phase 1 against
this exact legacy behavior) — no schema changes needed in this phase.

New dependencies: `stripe` (server SDK), `@stripe/stripe-js` +
`@stripe/react-stripe-js` (client). Not needed by any earlier phase.

## Checkout eligibility

Checkout requires a signed-in customer account. Clicking "Proceed to
checkout" while signed out redirects to `/register?callbackUrl=/checkout`
(reusing the Auth phase's `callbackUrl` mechanism — this is the integration
point that phase's spec flagged as a forward hook). On successful
register/login, the guest cart is merged (Shop & Cart phase's merge
endpoint) and the user lands back on `/checkout` automatically. Matches
legacy's `authWall`/`pendingCheckout` flow exactly, implemented with a real
redirect instead of an in-page wall component.

`POST /api/checkout` itself is gated by `requireCustomer()` regardless of
what the UI does — the server-side gate is independent of the client flow,
same as legacy.

### Guest order endpoint — ported as-is, per your decision

`POST /api/orders` — optionally authenticated (`optAuth` equivalent), rate
limited. Requires only `name`, `phone`, and non-empty `items`. Hardcodes
`shippingCents`/`taxCents` to `0`, `shippingMethod: 'legacy'`, forces
`method: 'card'`, creates an order with `paymentStatus: 'requires_payment'`
and **no PaymentIntent** — no payment processing happens through this path
at all. This exists in parallel with the real checkout flow below and is
not wired into any UI; it's kept for whatever external caller legacy had in
mind, exactly as legacy behaves.

## Address & contact form

Fields: name, email, phone, street, city, province (`<select>`, 13 Canadian
provinces/territories), postal code. No separate billing-address form in
the UI (the data model supports one — `Order.billingAddress` — but nothing
in checkout populates it, matching legacy exactly).

**Validation** (react-hook-form + Zod, re-validated server-side on submit,
identical rules both places):
- Name required.
- Email: standard format check.
- Phone: `/^[+()0-9 \-.]{7,20}$/`.
- Street ≥4 chars, city ≥2 chars.
- **Postal code**: Canada Post format (`/^[ABCEGHJKLMNPRSTVXY]\d[ABCEGHJKLMNPRSTVWXYZ] ?\d[ABCEGHJKLMNPRSTVWXYZ]\d$/` — first letter excludes D/F/I/O/Q/U/W/Z), normalized to `"A1A 1A1"` form.
- **Province cross-check**: the postal code's first letter implies a
  province (FSA letter map, e.g. `M→ON`, `V→BC`, `H/G/J→QC`); if the
  selected province doesn't match, reject with the specific mismatch
  message legacy uses ("Postal code X belongs to Y, not Z").

## Shipping calculation (`lib/shipping/`)

Pure functions, configured from `Settings.shipping` (already in the schema):

- **Zone matching**: FSA-prefix lookup, **longest matching prefix wins** —
  lets a specific-FSA override a whole-letter zone, same as legacy.
- No matching zone → unserviceable, exact error message pattern "Sorry — we
  do not deliver to {postalCode} yet."
- **Weight cutoff**: above `maxWeightKg` (default 500), rejected with
  "Orders over {max} kg need a custom freight quote — please contact us."
- **Free shipping**: `subtotalCents >= freeOverCents` (default $500) makes
  every delivery method free, not just standard.
- **Per-kg surcharge**: first 1kg included in the zone base rate; each
  additional kg (rounded up) adds `perKgCents` (default 0/disabled).
- **Methods**: Standard (×1) and Express (×2 of the computed base),
  labels/day-estimates from `Settings.shipping.methods`.

## Tax calculation (`lib/tax/`)

Per-province flat combined rate (GST/PST/HST/QST combinations) from
`Settings.tax.rates`, same 13-entry default table as legacy (AB 5% …
QC 14.975% … ON 13% etc.). Taxable base = subtotal + shipping unless
`Settings.tax.onShipping === false`. No tax shown until a destination is
address-verified (no silent `0%` presented as a real answer) — same as
legacy.

## Live checkout quote — `POST /api/checkout/quote`

No auth required (so the cart/checkout-step-1 page can preview totals
before login). Re-derives every line's price/stock from the live `Product`
table — **never trusts client-sent prices**. Debounced on the client
(React: a `useDebouncedCallback` hook replacing legacy's manual 320ms
timer — same effective debounce). Response shape mirrors legacy: subtotal,
shipping options + chosen method, tax breakdown, total, `addressReady`/
`serviceable` flags, issues array. **No discount codes** — the fields exist
for shape-consistency but are never populated, matching legacy's explicit
"no discount/promo codes anywhere" design.

## Order creation — `POST /api/checkout`

- **Idempotency**: client generates a UUID once per checkout attempt
  (`crypto.randomUUID()`), sent as `Idempotency-Key` header, required.
  Replaying the same key for the same user returns the existing order with
  no new charge — checked both before and inside the DB transaction.
- Re-validates address and re-computes the quote server-side from the
  posted cart (never trusts any client-asserted total).
- **Snapshots** everything at creation time (item prices/names/weights,
  computed totals, shipping address) — later product/price changes never
  retroactively affect an existing order.
- **Reserves stock** immediately (inside the same transaction as order
  insertion), released on cancellation/payment failure.
- **Order numbering**: `{invoicePrefix}-{year}-{4-digit sequence}` (e.g.
  `JNL-2026-0001`), from a monotonic counter (not reset per year, matching
  legacy's actual behavior despite the year-looking format).
- For the **card** method only (see the method-choice section just below):
  creates a Stripe customer if needed, creates a PaymentIntent for
  `order.totalCents` with its own provider-level idempotency key
  (`pi_{orderId}`), metadata linking back to the order. For **pay later**,
  none of this runs — no PaymentIntent, no Stripe customer, no
  `clientSecret` in the response.

## Payment method choice — card now vs. pay later (new in Plan 2)

Checkout presents a method choice before the payment step: **Card** (the
flow below) or **Pay later — invoice me** (`OrderMethod.bank`, reusing the
existing enum value rather than adding a new one; `cod` stays available at
the data layer for a future delivery-based flow but isn't exposed as a
checkout option yet, since nothing in this migration implements
cash-on-delivery logistics).

Choosing "pay later": `POST /api/checkout` creates the order exactly as
today (same snapshotting, stock reservation, idempotency key) but skips
PaymentIntent creation entirely — `method: 'bank'`, `paymentStatus`
stays `requires_payment`, and the response has no `clientSecret`/
`paymentIntentId` at all. The confirmation page shows "We'll follow up by
email with an invoice" instead of a payment panel. No automated trigger
ever marks this order paid — a staff member reconciles payment and updates
the order manually (Admin Dashboard phase's job; out of scope here).

## Payment flow — Stripe PaymentIntents + Elements

- Stripe Elements card field (or a saved card radio, bypassing the card
  field entirely) → `stripe.confirmCardPayment()`. 3D Secure is handled
  entirely by Stripe.js's own challenge UI — the app only branches on
  "succeeded" vs. "error" vs. "still pending," matching legacy.
- **Confirmation is never based on the browser's own response.** After a
  client-side "succeeded" result, the browser calls
  `POST /api/checkout/:id/sync`, which re-retrieves the PaymentIntent
  **from the provider** server-side and only then applies `markPaid()` if
  the provider agrees. The order page the user lands on always re-fetches
  fresh from the server. `paymentStatus` only ever flips to `paid` via the
  real webhook or this server-to-server sync — never a browser signal
  directly.
- **Retry** (`POST /api/checkout/:id/retry`): allowed from
  `requires_payment`/`failed`/`processing`; creates a fresh PaymentIntent
  with an attempt-numbered idempotency key.
- **Cancel** (`POST /api/checkout/:id/cancel`): blocked once paid/refunded;
  otherwise cancels the intent (best-effort), moves both status lifecycles
  to `cancelled`, releases stock.

## Sandbox mode

Activates whenever `STRIPE_SECRET_KEY` is unset (same condition as legacy).
UI shows a persistent "test payment environment" banner and a `<select>` of
simulated outcomes (succeed / fail / requires-authentication) instead of a
real card field, built in Plan 1 (`POST /api/payments/sandbox/confirm`).
That route now also `404`s if Stripe is actually configured, so it can't
be abused in a real deployment once live keys exist.

## Test vs. live gating

A `sk_test_...` key runs real Stripe test mode on its own. A `sk_live_...`
key is **ignored** (falls back to sandbox) unless `ALLOW_LIVE_PAYMENTS=true`
is also set — same deliberate safety valve as legacy, same env var name.

## ~~Saved cards~~ — cut from this migration (2026-12-02 decision)

~~SetupIntents flow (`setup_future_usage: off_session`), explicit opt-in
checkbox at checkout ("Save this card for faster checkout")...~~ Not built.
No `PaymentMethod` rows are ever created by this phase; the `PaymentMethod`
model stays in the schema unused. If this is wanted later, it's a fresh
scoping conversation, not a resumption of this spec.

## Idempotency & webhook safety

- HTTP-level idempotency key on order creation; provider-level idempotency
  key on every PaymentIntent call (`pi_{orderId}`), scoped to avoid
  colliding with retries.
- **Webhook signature verification**: Stripe's `t=...,v1=...` HMAC-SHA256
  scheme, 5-minute timestamp tolerance, timing-safe comparison. Only the
  real Stripe webhook route needs this — sandbox mode mutates state
  directly (Plan 1) since there's no network boundary to forge a request
  across, so the "shared logic" property that matters is the order/payment
  state-machine functions both paths call, not a literal shared HTTP
  signature check.
- **Replay protection**: every webhook event's provider id is checked
  against the `WebhookEvent` table before any side effect runs; duplicates
  are a complete no-op.
- **Out-of-order events**: a `succeeded` event arriving for an order
  already in a terminal/incompatible state doesn't corrupt state — it's
  recorded as a `reconcile` note + audit entry for manual follow-up,
  matching legacy's `markPaid()` behavior exactly.

## Order/payment state machines (`lib/orders/`)

Implements the transition-guard functions (`canPayment`, `canFulfillment`,
`applyPaymentStatus`, `applyFulfillmentStatus`) against the enums already
in the Foundation schema, with the exact transition tables from the legacy
research:

**Payment**: `requires_payment → {processing, paid, failed, cancelled}` ·
`processing → {paid, failed, cancelled}` · `paid → {refund_pending,
partially_refunded, refunded}` · `refund_pending → {refunded,
partially_refunded, paid}` · `partially_refunded → {refunded,
partially_refunded}` · `failed → {requires_payment, processing, paid,
cancelled}` · `cancelled`/`refunded` terminal.

**Fulfillment**: `unfulfilled → {processing, shipped, out_for_delivery,
delivered, cancelled}` · `processing → {shipped, out_for_delivery,
delivered, cancelled}` · `shipped → {out_for_delivery, delivered}` ·
`out_for_delivery → {delivered, shipped}` · `delivered`/`cancelled`
terminal.

A no-op transition (`from === to`) is always allowed. Every successful
transition appends an `OrderEvent` with a human label, driving the
customer-facing order timeline built in the Customer Dashboard phase.

## ~~Refunds~~ — cut from this migration (2026-12-02 decision)

~~This phase implements `applyRefund()`... and `applyRefundEvent()`...~~ Not
built, not even as domain-logic-only. `PaymentStatus` keeps its
`refund_pending`/`partially_refunded`/`refunded` values (the enum isn't
worth a migration to trim), but nothing in this codebase ever transitions
an order into them. If refunds are needed later, that's a fresh scoping
conversation for whichever phase picks it up, most likely Admin Dashboard.

## Confirmation & error UI

- Success: cart cleared, navigates to the order page, which always reflects
  a fresh server read of `paymentStatus` — never an optimistic client flag.
- Failure: inline error message, order cleared from client state so the pay
  button reappears for a clean retry; a failed order's detail page shows
  the stored `lastPaymentError` and a retry affordance.
- Requires-action (3DS still pending after `confirmCardPayment` resolves):
  "Your bank needs a moment to confirm this payment. Check the order page
  shortly." — directs to server truth rather than claiming success.

## Out of scope

- Order history list, order detail page, invoice download — Customer Dashboard phase.
- Admin order/payment/invoice tabs, manually sending an invoice for a
  pay-later order — Admin Dashboard phase.
- **Saved cards and refund processing — cut entirely (2026-12-02 decision),
  not deferred.** Neither is planned for a later phase as things stand;
  see the struck-through sections above for what was originally scoped.

## Testing

Vitest unit tests for the shipping zone-matching/longest-prefix logic, tax
calculation, the state-machine transition guards, and idempotency-key
replay behavior — this phase has the highest-stakes logic in the whole
migration (money, state transitions) and the most to lose from a subtle
regression, so coverage here matters more than anywhere else so far.
