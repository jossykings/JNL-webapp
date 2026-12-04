# JNL Webapp

Joneli Industries' storefront, customer account dashboard, and admin
dashboard — project engineering, distribution and procurement, built as a
Next.js app with a Postgres database behind it.

## Tech stack

- **Next.js 16** (App Router), **React 19**, **TypeScript**
- **Tailwind CSS v4** + **shadcn**-style UI components (`components/ui/`)
- **Prisma** ORM against **PostgreSQL** (run locally via Docker Compose)
- **Zustand** for client state (the cart)
- **react-hook-form** + **Zod** for form handling and validation
- **Stripe** for payments — a local, clearly-labelled **sandbox** mode runs
  automatically when no Stripe key is configured, so the full checkout flow
  works without a Stripe account
- **react-toastify** for request feedback; **Cloudinary** for product/branding
  image uploads
- **Vitest** for tests

## Getting started

1. Install Node.js 20+ and Docker.
2. `npm install`
3. `cp .env.example .env` and fill in the values you need — at minimum
   `SECRET` (session signing key, e.g. `openssl rand -hex 32`),
   `ADMIN_EMAIL` and `ADMIN_PASSWORD` (used once by the database seed to
   create the first admin account; see `.env.example` for what every
   variable does, including the optional Stripe and Cloudinary keys).
4. Start Postgres: `docker compose up -d`
5. Apply the schema: `npx prisma migrate dev`
6. Seed the database: `npx prisma db seed` — creates the settings row, the
   admin account from `ADMIN_EMAIL`/`ADMIN_PASSWORD`, and the starter
   product catalog.
7. `npm run dev` → http://localhost:3000. Sign in to the admin dashboard at
   `/admin/login` with the email/password from step 3.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` / `npm start` | Production build / start |
| `npm test` | Run the Vitest suite |
| `npm run lint` | ESLint |
| `npm run format` | Prettier, write mode |
| `npx prisma migrate dev` | Apply schema migrations |
| `npx prisma db seed` | Seed settings, the admin account, and the catalog |

## Project structure

```
app/
  (auth)/          -- login, register, password reset, admin login
  (root)/          -- public marketing pages, shop, cart, checkout, account
  admin/           -- staff-only dashboard (sales, products, orders,
                      invoices, payments, quotes, settings)
  api/             -- route handlers backing all of the above
components/        -- client components, grouped by area (auth, account,
                      admin, shop, checkout, marketing, layout, ui)
contexts/          -- AuthProvider (client-side auth state)
lib/               -- DAL functions, validation schemas, business logic
                      (orders, payments, shipping, tax, invoices, auth)
prisma/            -- schema.prisma, migrations, seed.ts
```

Pages are server components that fetch their own initial data through the
`lib/dal/*` functions; interactive pieces are client components calling the
`app/api/*` routes.

## What's here

**Storefront & shop** — marketing pages, a product catalog with a shop
page, guest and signed-in carts (the guest cart survives login/registration
via a merge step), address-validated checkout with live shipping/tax
quoting, and card payments through Stripe (or the local sandbox).

**Customer account** — order history and detail (with cancel/retry-payment
actions), invoices, notifications, and profile/password management.

**Admin dashboard** (`/admin`, staff-only) — sales overview, product CRUD
with Cloudinary image uploads, order management (fulfillment, tracking),
invoices, payments, quotes, and a settings page covering every editable
site setting (branding, shop carousel, shipping zones/methods, tax rates,
invoicing details).

**Auth** — email/password accounts for both customers and staff, password
reset by email token, and a client-side `AuthProvider` context so the
header and other UI react to login/logout immediately. There is no
environment-variable-based admin login: the first admin account comes from
the database seed (see Getting started), and `POST /api/admin/staff`
(signed in as an existing "super" admin) creates additional staff accounts
— there's no dashboard page for that yet, just the route.

## Database seeding

`prisma/seed.ts` is idempotent (safe to re-run) and seeds, in order: site
settings, the first admin account, the product catalog, and whatever
historical demo data exists in `legacy/data/db.json` (users, carts, quotes,
messages, audit log entries, and notifications) — each by its original id,
so re-running the seed never creates duplicates. It logs what it skipped
and why (e.g. demo notifications referencing accounts that no longer exist
in that fixture).

## Testing

```bash
npm test        # Vitest -- DAL functions, validation schemas, and
                 # business logic (pricing, tax, shipping, auth sessions)
npm run lint     # ESLint
```

Tests that touch the database run against the same Postgres instance as
`DATABASE_URL` points to; run them against a disposable database rather
than one with data you care about.

## Before deploying

- Set a strong, unique `SECRET` and keep `.env` out of version control.
- Use real Stripe keys and set `ALLOW_LIVE_PAYMENTS=true` only once you're
  ready to take real payments; until then the app stays in sandbox/test
  mode automatically.
- Serve over HTTPS and set `SITE_URL` to your real origin.
- Run `npx prisma migrate deploy` (not `migrate dev`) against production.
