# Foundation Phase — Next.js Migration Design

## Context

The JNL Shop (Joneli Industries Inc.) is currently a single Express process
(`server.js`, 1,372 lines) plus `lib/*.js` backend modules, serving a
hand-rolled hash-routed SPA (`public/app.js`, 2,501 lines) over a flat JSON
file database (`data/db.json`). Per `CLAUDE.md`, the project is being rewritten
to Next.js + TypeScript, with shadcn/ui, Tailwind, Prisma/Postgres, and a
server-component-first data flow.

This rewrite is too large for a single spec. It is being decomposed into
sequential sub-projects, each with its own design → plan → implementation
cycle:

1. **Foundation** (this document)
2. Auth & data layer
3. Public marketing pages
4. Shop & cart
5. Checkout & payments
6. Customer account dashboard
7. Admin dashboard (likely split further — 13 tabs)

This document specs **Foundation** only: the scaffold every later phase
builds on. It produces a working empty shell with no real features yet.

## Migration strategy

Full rewrite, built in parallel. The new Next.js app is developed against its
own Postgres database (seeded from the current `data/db.json`) while the
existing Express app keeps running untouched in production. There is no
reverse-proxy/strangler-fig coexistence — the two apps do not share a database
or run side by side in production. The cutover to the new app happens in one
switch once a later phase reaches feature parity for the routes it replaces.

## Repo layout

The current Express app moves into `legacy/` immediately, and the Next.js app
is scaffolded at the repo root from the start:

```
legacy/
  server.js
  lib/
  public/
  data/
(repo root)
  app/
  components/
  lib/
  stores/
  prisma/
  package.json        — new Next.js project
```

`legacy/` is kept running as-is (own `package.json`/scripts if needed) until
the full rewrite reaches parity and is cut over; it is deleted at that point,
not before.

## Stack

- **Next.js**, App Router, latest stable release at implementation time — not
  pinned to a specific major version in this spec.
- **TypeScript**
- **Tailwind CSS v4** — CSS-first theming (`@theme` block in `app/globals.css`)
  rather than `tailwind.config.ts`, so brand tokens live directly in global CSS
  per the CLAUDE.md goal.
- **shadcn/ui** — installed via its CLI on top of the Tailwind v4 setup,
  aliased onto the brand tokens below.
- **Prisma ORM + PostgreSQL**, run locally via Docker Compose.
- **Zustand** for client-side state, **react-hook-form + Zod** for forms and
  validation.
- **ESLint + Prettier** for linting/formatting. No test runner is introduced
  in this phase — there is no logic yet to test; a runner (e.g. Vitest) is
  added in the phase that first needs one.
- Package manager: npm (consistent with the existing `package-lock.json`).

## Brand color tokens

Extracted from `legacy/public/style.css`:

| Token                  | Light     | Dark      | Role                        |
| ---------------------- | --------- | --------- | --------------------------- |
| `--color-jnl-bg`       | `#f4f6fb` | `#0b1220` | page background             |
| `--color-jnl-card`     | `#ffffff` | `#131d33` | surface/card background     |
| `--color-jnl-ink`      | `#0e1a33` | `#eef2fa` | primary text                |
| `--color-jnl-muted`    | `#5a6782` | `#9aa8c4` | secondary text              |
| `--color-jnl-navy`     | `#0b1220` | `#060b15` | header/footer dark surface  |
| `--color-jnl-line`     | `#e1e6f0` | `#24304d` | borders                     |
| `--color-jnl-accent`   | `#ff7a1a` | same      | primary brand orange (CTAs) |
| `--color-jnl-accent-2` | `#2f6bff` | same      | secondary blue              |

These are defined in a Tailwind v4 `@theme` block in `app/globals.css`, with
shadcn's expected semantic aliases (`--primary`, `--background`, `--foreground`,
etc.) mapped onto the `--color-jnl-*` tokens so every shadcn component picks up
the brand automatically, with no per-component overrides.

## Theming (light/dark)

The current site sets `data-theme="light|dark"` on `<html>` via a small
inline script in `<head>`, run before first paint, reading `localStorage` and
falling back to `prefers-color-scheme` when nothing is stored. This exact
mechanism is replicated directly in the Next.js root layout (an inline
`<script>` in `app/layout.tsx`'s `<head>`, same attribute and fallback logic)
rather than adopting `next-themes` — it is a ~10-line script that already
works correctly, and avoids an extra dependency for no behavioral gain. The
theme-toggle button is a small client component; everything else in the
header/footer stays server-rendered.

## Base layout

Header (logo, nav links, theme toggle, mobile hamburger menu) and footer are
rebuilt as React server components matching the current markup/structure 1:1,
styled with Tailwind using the brand tokens instead of hand-written CSS. The
hamburger menu and theme toggle are the only client components
(`"use client"`) in the layout; everything else is server-rendered. Responsive
behavior matches the current breakpoints (390px / tablet / desktop, no
horizontal overflow).

## Data access & data flow

No component — server or client — imports the Prisma client directly. Data
access is centralized in a DAL:

- `lib/prisma.ts` — Prisma client singleton. Imported **only** by the DAL.
- `lib/dal/*.ts` — one module per domain (e.g. `settings.ts`, `products.ts`,
  `orders.ts`), exporting plain async functions (`getSettingsForHeader()`,
  `getProducts()`, …). This is the only layer allowed to import
  `lib/prisma.ts`.

Two call paths, both ending at the DAL:

- **Server components** call DAL functions directly for a page's initial data
  (`app/page.tsx` → `getSettingsForHeader()`), per the "pages fetch initial
  data" goal in CLAUDE.md.
- **Client components** never call the DAL directly. They call
  `fetch('/api/...')`; the API route handler (`app/api/**/route.ts`) calls the
  same DAL function and returns JSON. Client-side state after first paint is
  held in Zustand stores, updated via these fetch calls (e.g. from a
  `useEffect`), per the CLAUDE.md data-flow goal.

So: `server component → DAL → Prisma` for first paint, and
`client component → API route → DAL → Prisma` for updates. Server components
and API routes share identical query logic through the DAL; they differ only
in how the result reaches the browser.

Forms use `react-hook-form` with Zod resolvers; the same Zod schemas are
reused for API route input validation (`lib/validations/*.ts`).

## Directory structure

```
app/
  layout.tsx           — root layout: theme script, header, footer
  page.tsx             — placeholder home page
  globals.css          — Tailwind v4 @theme block with brand tokens
  api/                 — route handlers, call DAL functions
components/
  ui/                  — shadcn-generated primitives
  layout/              — header, footer, theme-toggle, mobile-menu
lib/
  prisma.ts            — Prisma client singleton (DAL-only import)
  dal/                 — data access layer, one module per domain
  validations/         — shared Zod schemas
stores/                — Zustand stores
prisma/
  schema.prisma
  seed.ts              — imports legacy/data/db.json into Postgres
legacy/                — current server.js/public/lib/data, untouched
docker-compose.yml     — Postgres service for local dev
```

## Prisma schema

Full schema now (all entities), even though most are not used until later
phases — this avoids repeated migrations as each phase lands and gives every
phase a stable contract to build against.

**Design decisions:**

- All money is stored as integer cents (`Int`), matching the existing
  `*Cents` fields in the legacy app. The legacy decimal duplicate fields
  (`pr`, `total`, etc., kept in the old JSON DB for backward compatibility)
  are **not** carried forward — they were a shim for the old flat-file
  structure and serve no purpose in a clean relational schema.
- Status fields become Prisma `enum`s instead of free-text strings:
  `PaymentStatus`, `FulfillmentStatus`, `StaffRole`, `InvoiceType`,
  `InvoiceSource`, `OrderMethod`.
- The legacy `discounts` collection is dropped entirely: the current app has
  no promo/discount code feature (confirmed in `README.md`), the collection
  is never populated, and CLAUDE.md does not ask for one.
- Page-view counters (`views` in the old settings object) are low-value
  analytics, kept as a single `Json` field on `Settings` rather than a
  dedicated table.

**Entities:**

- `Settings` — singleton row: site identity, contact info, currency, tax
  config (`Json`), shipping config (`Json`: zones/methods/rates), hero
  carousel (`Json`), invoice numbering config, `views` (`Json`).
- `Product` — sku, name, category, priceCents, icon, image, description,
  stock, weightKg, active.
- `Project` — engineering-projects showcase entries (title, summary, image,
  status) shown on the Engineering page and managed from the admin "Projects"
  tab.
- `User` (customer) — name, email, passwordHash, tokenVersion, createdAt,
  defaultPaymentMethodId.
  - `Address[]` — street, city, province, postalCode, country, phone, label,
    isDefault.
  - `PaymentMethod[]` — providerId, brand, last4, expMonth, expYear,
    isDefault, sandbox, createdAt.
  - `Notification[]` — type, title, body, orderId, read, createdAt.
- `Staff` — name, email, passwordHash, role (`StaffRole`: admin | super).
- `Cart` — one per `User` → `CartItem[]` (productId, qty).
- `Order` — number, userId (nullable for guest orders), customer snapshot
  fields, shippingAddress (`Json`), billingAddress (`Json`, nullable), method
  (`OrderMethod`), channel, paymentStatus (`PaymentStatus`), fulfillmentStatus
  (`FulfillmentStatus`), subtotalCents, discountCents, shippingCents,
  shippingMethod, shippingLabel, taxCents, taxLabel, taxRate, taxLines
  (`Json`), totalCents, currency, paymentIntentId, providerCustomerId,
  invoiceId, invoiceNumber, estimateDeliveryAt, idempotencyKey,
  lastPaymentError, refundedCents, createdAt, updatedAt.
  - `OrderLine[]` — productId, name, sku, qty, unitCents, lineCents,
    weightKg, category.
  - `OrderEvent[]` — type, label, actor, note, meta (`Json`), at.
  - `Refund[]` — providerRefundId, amountCents, status, date, source.
  - `Shipment` (1:1) — carrier, trackingNumber, trackingUrl, status →
    `TrackingEvent[]` (status, label, at, source).
- `Quote`, `Message` — contact/quote form submissions: name, email, phone,
  details/message, status, createdAt.
- `Invoice` — number, type (`InvoiceType`: invoice | credit_note), source
  (`InvoiceSource`: order | admin), orderId (nullable), orderNumber, userId
  (nullable), date, dueDate, subtotalCents, discountCents, shippingCents,
  taxCents, taxLabel, taxRate, totalCents, currency, paymentStatus,
  transactionRef, notes, snapshot (`Json`), file, bytes, createdBy,
  providerRefundId.
- `Payment` — ledger row mirroring the provider: orderId, intentId, status,
  amountCents, refundedCents, outcome, lastError, createdAt, updatedAt.
- `PaymentIntent`, `SetupIntent` — raw provider-intent records (orderId,
  amountCents, currency, customerId, status, metadata `Json`, sandbox, …).
- `WebhookEvent` — idempotency store: provider event id (unique), type,
  receivedAt, processed, outcome.
- `AuditLog` — at, actor, actorId, role, action, target, targetId, ip, meta
  (`Json`).

The exact field types/relations above are a design-level sketch; precise
Prisma syntax, indexes, and cascade rules are worked out in the
implementation plan, not this document.

## Docker Compose

A single `postgres:16-alpine` service with a named volume for persistence, a
healthcheck, and credentials sourced from `.env`
(`POSTGRES_USER`/`POSTGRES_PASSWORD`/`POSTGRES_DB`), exposed on `5432`.
`DATABASE_URL` is added to `.env`/`.env.example` alongside the existing
Stripe/mail/carrier variables (which are kept, unused until their respective
phases).

## Seed script

`prisma/seed.ts` reads `legacy/data/db.json` and imports it into Postgres via
Prisma Client — settings, the 3 demo products, default tax/shipping
configuration — run through `npx prisma db seed`, so the new app starts with
the same demo data as the current one.

## Error handling

Root-level `error.tsx` and `not-found.tsx` boundaries only. There are no real
pages or data-dependent UI yet in this phase to need more specific error
handling; later phases add their own boundaries as needed.

## Definition of done

- `npm run dev` renders the header, footer, and theme toggle on a blank home
  page with no console errors, and the theme toggle persists across reloads
  with no flash of the wrong theme.
- `npm run lint` passes clean.
- `docker compose up` brings up Postgres successfully.
- `npx prisma migrate dev && npx prisma db seed` applies the schema and
  populates it from `legacy/data/db.json`.
- `npx prisma studio` shows the seeded data.
- `legacy/` still runs exactly as before, untouched.
