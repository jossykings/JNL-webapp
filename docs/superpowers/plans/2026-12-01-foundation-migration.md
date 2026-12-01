# Foundation Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up a new Next.js + TypeScript app at the repo root (Tailwind v4, shadcn/ui, Prisma/Postgres, DAL-mediated data flow) that renders a brand-matched header/footer/theme-toggle shell, while the current Express app keeps running untouched under `legacy/`.

**Architecture:** The existing app moves into `legacy/` first. A fresh Next.js (App Router) project is scaffolded at the root in an isolated temp directory, then merged in without clobbering `README.md`/`.gitignore`. Brand colors become CSS custom properties in `app/globals.css`, selected by a `data-theme` attribute matching the legacy no-flash script. A full Prisma schema models every entity from the legacy JSON database; a seed script imports `legacy/data/db.json` into Postgres (via Docker Compose). All reads go through a data-access layer (`lib/dal/*`) — server components call it directly, client components only ever reach it through API routes.

**Tech Stack:** Next.js (latest, App Router), TypeScript, Tailwind CSS v4, shadcn/ui, Prisma ORM, PostgreSQL via Docker Compose, ESLint + Prettier. No test runner is introduced in this phase — there is no business logic yet to unit-test; every task is verified with build/lint/manual-check commands instead.

**Reference spec:** `docs/superpowers/specs/2026-12-01-foundation-migration-design.md`

---

### Task 1: Move the Express app into `legacy/`

**Files:**

- Move: `server.js`, `lib/`, `public/`, `data/`, `package.json`, `package-lock.json` → `legacy/`
- Create: `legacy/.env` (copy of current `.env`)

- [ ] **Step 1: Create the legacy directory and move tracked files with git**

```bash
mkdir legacy
git mv server.js lib public data package.json package-lock.json legacy/
```

- [ ] **Step 2: Move the existing node_modules out and copy the env file**

```bash
rm -rf node_modules
cp .env legacy/.env
```

- [ ] **Step 3: Verify the legacy app still runs**

```bash
cd legacy
npm install
npm start &
sleep 2
curl -s http://localhost:3000 | grep -o '<title>[^<]*</title>'
kill %1
cd ..
```

Expected: the `curl` output prints `<title>Joneli Industries Inc.</title>` (or whatever title `legacy/public/index.html` contains), confirming the server still boots and serves the storefront from its new location.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "Move Express app into legacy/ ahead of Next.js scaffold"
```

---

### Task 2: Scaffold the Next.js app at the repo root

**Files:**

- Create (via CLI, merged into root): `app/`, `public/`, `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.*`, ESLint config, `node_modules/`
- Modify: `.gitignore` (merge in Next.js's generated ignores)

- [ ] **Step 1: Scaffold into an isolated temp directory**

```bash
npx create-next-app@latest jnl-web-tmp --typescript --tailwind --eslint --app --no-src-dir --import-alias "@/*"
```

Expected: command exits 0 and `jnl-web-tmp/` contains `app/`, `package.json`, `tsconfig.json`.

- [ ] **Step 2: Merge the generated project into the repo root**

Root already has `README.md` and `.gitignore` for the existing project — keep both, merging the generated `.gitignore` into the existing one instead of overwriting it.

```bash
cd jnl-web-tmp
for f in * .[!.]*; do
  case "$f" in
    README.md) continue ;;
    .gitignore) cat "$f" >> ../.gitignore; continue ;;
    *) mv "$f" ../"$f" ;;
  esac
done
cd ..
rm -rf jnl-web-tmp
```

- [ ] **Step 3: Verify the app builds**

```bash
npm run build
```

Expected: output ends with `Compiled successfully` and a route summary listing `/`.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "Scaffold Next.js app at repo root"
```

---

### Task 3: Add Prettier

**Files:**

- Create: `.prettierrc.json`
- Modify: `package.json` (add `format` script)
- Modify: ESLint config (disable rules that conflict with Prettier)

- [ ] **Step 1: Install Prettier and the ESLint integration**

```bash
npm install -D prettier eslint-config-prettier
```

- [ ] **Step 2: Write `.prettierrc.json`**

```json
{
  "semi": true,
  "singleQuote": false,
  "trailingComma": "es5",
  "printWidth": 100
}
```

- [ ] **Step 3: Add `prettier` to the ESLint config's `extends` array**

Open the generated ESLint config (`eslint.config.mjs` for flat config, or `.eslintrc.json` for the legacy format — whichever `create-next-app` produced) and add `"prettier"` as the last entry of the config/extends list so Prettier's rule-disabling takes effect after Next's rules.

- [ ] **Step 4: Add a `format` script to `package.json`**

```json
"scripts": {
  "format": "prettier --write ."
}
```

(Add this alongside the existing `dev`/`build`/`start`/`lint` scripts `create-next-app` generated — do not remove them.)

- [ ] **Step 5: Verify**

```bash
npm run format
npm run lint
```

Expected: `format` reports files it reformatted (or none, if already clean) with exit 0; `lint` reports no errors.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Add Prettier and wire it into ESLint"
```

---

### Task 4: Install and initialize shadcn/ui

**Files:**

- Create: `components.json`, `lib/utils.ts`, `components/ui/button.tsx`

- [ ] **Step 1: Initialize shadcn/ui with defaults**

```bash
npx shadcn@latest init -d -y
```

If it prompts anyway, accept every default.

Expected: `components.json` and `lib/utils.ts` are created, and `app/globals.css` is rewritten with shadcn's placeholder token set (this gets replaced with the brand palette in Task 5).

- [ ] **Step 2: Add the Button component**

```bash
npx shadcn@latest add button -y
```

Expected: `components/ui/button.tsx` is created.

- [ ] **Step 3: Verify**

```bash
npm run build
```

Expected: `Compiled successfully`.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "Initialize shadcn/ui and add the Button component"
```

---

### Task 5: Replace `app/globals.css` with the brand color tokens

**Files:**

- Modify: `app/globals.css` (full replacement)

- [ ] **Step 1: Replace the file contents**

Replace the entire contents of `app/globals.css` with:

```css
@import "tailwindcss";
@custom-variant dark (&:is([data-theme="dark"] *));

:root {
  --jnl-bg: #f4f6fb;
  --jnl-card: #ffffff;
  --jnl-ink: #0e1a33;
  --jnl-muted: #5a6782;
  --jnl-navy: #0b1220;
  --jnl-line: #e1e6f0;
  --jnl-accent: #ff7a1a;
  --jnl-accent-2: #2f6bff;
  --jnl-destructive: #d92d20;
}

[data-theme="dark"] {
  --jnl-bg: #0b1220;
  --jnl-card: #131d33;
  --jnl-ink: #eef2fa;
  --jnl-muted: #9aa8c4;
  --jnl-navy: #060b15;
  --jnl-line: #24304d;
  --jnl-accent: #ff7a1a;
  --jnl-accent-2: #2f6bff;
  --jnl-destructive: #e0493e;
}

@theme inline {
  --radius: 0.5rem;

  --color-jnl-bg: var(--jnl-bg);
  --color-jnl-card: var(--jnl-card);
  --color-jnl-ink: var(--jnl-ink);
  --color-jnl-muted: var(--jnl-muted);
  --color-jnl-navy: var(--jnl-navy);
  --color-jnl-line: var(--jnl-line);
  --color-jnl-accent: var(--jnl-accent);
  --color-jnl-accent-2: var(--jnl-accent-2);

  --color-background: var(--jnl-bg);
  --color-foreground: var(--jnl-ink);
  --color-card: var(--jnl-card);
  --color-card-foreground: var(--jnl-ink);
  --color-popover: var(--jnl-card);
  --color-popover-foreground: var(--jnl-ink);
  --color-border: var(--jnl-line);
  --color-input: var(--jnl-line);
  --color-ring: var(--jnl-accent);

  --color-primary: var(--jnl-accent);
  --color-primary-foreground: #ffffff;
  --color-secondary: var(--jnl-accent-2);
  --color-secondary-foreground: #ffffff;
  --color-muted: var(--jnl-line);
  --color-muted-foreground: var(--jnl-muted);
  --color-accent: var(--jnl-line);
  --color-accent-foreground: var(--jnl-ink);
  --color-destructive: var(--jnl-destructive);
  --color-destructive-foreground: #ffffff;
}

body {
  background-color: var(--color-background);
  color: var(--color-foreground);
}
```

- [ ] **Step 2: Verify**

```bash
npm run build
```

Expected: `Compiled successfully` (confirms the CSS is syntactically valid and Tailwind v4 accepts the `@theme inline` block).

- [ ] **Step 3: Commit**

```bash
git add app/globals.css
git commit -m "Replace shadcn default tokens with JNL brand color tokens"
```

---

### Task 6: Add Docker Compose Postgres and env vars

**Files:**

- Create: `docker-compose.yml`
- Modify: `.env`
- Modify: `.env.example`

- [ ] **Step 1: Write `docker-compose.yml`**

```yaml
services:
  postgres:
    image: postgres:16-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-jnl}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-jnl_dev_password}
      POSTGRES_DB: ${POSTGRES_DB:-jnl}
    ports:
      - "5432:5432"
    volumes:
      - jnl_postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-jnl}"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  jnl_postgres_data:
```

- [ ] **Step 2: Append Postgres vars to `.env` and `.env.example`**

Append to `.env`:

```
POSTGRES_USER=jnl
POSTGRES_PASSWORD=jnl_dev_password
POSTGRES_DB=jnl
DATABASE_URL=postgresql://jnl:jnl_dev_password@localhost:5432/jnl
```

Append to `.env.example` (same keys, with the password/placeholder values left blank or generic since this file is meant to be copied, not run from):

```
# --- Database (Postgres) ----------------------------------------------------
POSTGRES_USER=jnl
POSTGRES_PASSWORD=
POSTGRES_DB=jnl
DATABASE_URL=postgresql://jnl:@localhost:5432/jnl
```

- [ ] **Step 3: Verify Postgres starts and becomes healthy**

```bash
docker compose up -d
sleep 3
docker compose ps
```

Expected: the `postgres` row shows `healthy` in its status.

- [ ] **Step 4: Commit**

```bash
git add docker-compose.yml .env.example
git commit -m "Add Docker Compose Postgres service and DATABASE_URL"
```

(`.env` is git-ignored and is not staged.)

---

### Task 7: Write the full Prisma schema and run the first migration

**Files:**

- Create: `prisma/schema.prisma`

- [ ] **Step 1: Install Prisma**

```bash
npm install prisma --save-dev
npm install @prisma/client
```

- [ ] **Step 2: Write `prisma/schema.prisma`**

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum PaymentStatus {
  requires_payment
  processing
  paid
  failed
  cancelled
  refund_pending
  partially_refunded
  refunded
}

enum FulfillmentStatus {
  unfulfilled
  processing
  shipped
  out_for_delivery
  delivered
  cancelled
}

enum StaffRole {
  admin
  super
}

enum InvoiceType {
  invoice
  credit_note
}

enum InvoiceSource {
  order
  admin
}

enum OrderMethod {
  card
  cod
  bank
}

model Settings {
  id                    Int      @id @default(1)
  name                  String
  logo                  String   @default("")
  heroImg               String   @default("")
  hero                  String   @default("")
  tag                   String   @default("")
  about                 String   @default("")
  email                 String   @default("")
  phone                 String   @default("")
  shopEmail             String   @default("")
  shopPhone             String   @default("")
  addr                  String   @default("")
  hours                 String   @default("")
  cur                   String   @default("$")
  currencyCode          String   @default("cad")
  whatsapp              String   @default("")
  gaId                  String   @default("")
  bank                  String   @default("")
  legalName             String   @default("")
  legalAddr             String   @default("")
  gstNumber             String   @default("")
  invoicePrefix         String   @default("JNL")
  invoiceRetentionYears Int      @default(7)
  lowStockThreshold     Int      @default(5)
  tax                   Json
  shipping              Json
  carousel              Json
  views                 Json     @default("{}")
  updatedAt             DateTime @updatedAt
}

model Product {
  id          String      @id @default(cuid())
  sku         String      @unique
  name        String
  category    String
  priceCents  Int
  icon        String      @default("")
  image       String      @default("")
  description String      @default("")
  stock       Int         @default(0)
  weightKg    Float       @default(1)
  active      Boolean     @default(true)
  createdAt   DateTime    @default(now())
  updatedAt   DateTime    @updatedAt
  orderLines  OrderLine[]
  cartItems   CartItem[]
}

model Project {
  id        String   @id @default(cuid())
  title     String
  summary   String   @default("")
  image     String   @default("")
  status    String   @default("draft")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model User {
  id                     String          @id @default(cuid())
  name                   String
  email                  String          @unique
  passwordHash           String
  tokenVersion           Int             @default(0)
  defaultPaymentMethodId String?
  createdAt              DateTime        @default(now())
  updatedAt              DateTime        @updatedAt
  addresses              Address[]
  paymentMethods         PaymentMethod[]
  notifications          Notification[]
  cart                   Cart?
  orders                 Order[]
}

model Address {
  id         String   @id @default(cuid())
  userId     String
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  label      String   @default("")
  street     String
  city       String
  province   String
  postalCode String
  country    String   @default("CA")
  phone      String   @default("")
  isDefault  Boolean  @default(false)
  createdAt  DateTime @default(now())
}

model PaymentMethod {
  id         String   @id @default(cuid())
  userId     String
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  providerId String
  brand      String
  last4      String
  expMonth   Int
  expYear    Int
  isDefault  Boolean  @default(false)
  sandbox    Boolean  @default(false)
  createdAt  DateTime @default(now())
}

model Notification {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  type      String
  title     String
  body      String
  orderId   String?
  read      Boolean  @default(false)
  createdAt DateTime @default(now())
}

model Staff {
  id           String    @id @default(cuid())
  name         String
  email        String    @unique
  passwordHash String
  role         StaffRole @default(admin)
  createdAt    DateTime  @default(now())
}

model Cart {
  id        String     @id @default(cuid())
  userId    String     @unique
  user      User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  items     CartItem[]
  updatedAt DateTime   @updatedAt
}

model CartItem {
  id        String  @id @default(cuid())
  cartId    String
  cart      Cart    @relation(fields: [cartId], references: [id], onDelete: Cascade)
  productId String
  product   Product @relation(fields: [productId], references: [id])
  qty       Int
}

model Order {
  id                 String            @id @default(cuid())
  number             String            @unique
  userId             String?
  user               User?             @relation(fields: [userId], references: [id])
  customerName       String
  customerEmail      String
  customerPhone      String            @default("")
  shippingAddress    Json
  billingAddress     Json?
  method             OrderMethod       @default(card)
  channel            String            @default("online")
  paymentStatus      PaymentStatus     @default(requires_payment)
  fulfillmentStatus  FulfillmentStatus @default(unfulfilled)
  subtotalCents      Int
  discountCents      Int               @default(0)
  discountCode       String            @default("")
  shippingCents      Int
  shippingMethod     String            @default("standard")
  shippingLabel      String            @default("")
  taxCents           Int
  taxLabel           String            @default("")
  taxRate            Float             @default(0)
  taxLines           Json
  totalCents         Int
  currency           String            @default("cad")
  paymentIntentId    String            @default("")
  providerCustomerId String            @default("")
  invoiceId          String            @default("")
  invoiceNumber      String            @default("")
  estimateDeliveryAt String            @default("")
  idempotencyKey     String            @default("")
  lastPaymentError   String            @default("")
  refundedCents      Int               @default(0)
  createdAt          DateTime          @default(now())
  updatedAt          DateTime          @updatedAt
  lines              OrderLine[]
  events             OrderEvent[]
  refunds            Refund[]
  shipment           Shipment?
  invoices           Invoice[]
  payments           Payment[]
  paymentIntents     PaymentIntent[]
}

model OrderLine {
  id        String  @id @default(cuid())
  orderId   String
  order     Order   @relation(fields: [orderId], references: [id], onDelete: Cascade)
  productId String
  product   Product @relation(fields: [productId], references: [id])
  name      String
  sku       String
  qty       Int
  unitCents Int
  lineCents Int
  weightKg  Float
  category  String  @default("")
}

model OrderEvent {
  id      String   @id @default(cuid())
  orderId String
  order   Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)
  type    String
  label   String
  actor   String   @default("system")
  note    String   @default("")
  meta    Json?
  at      DateTime @default(now())
}

model Refund {
  id               String   @id @default(cuid())
  orderId          String
  order            Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)
  providerRefundId String
  amountCents      Int
  status           String
  date             DateTime @default(now())
  source           String   @default("webhook")
}

model Shipment {
  id             String          @id @default(cuid())
  orderId        String          @unique
  order          Order           @relation(fields: [orderId], references: [id], onDelete: Cascade)
  carrier        String          @default("")
  trackingNumber String          @default("")
  trackingUrl    String          @default("")
  status         String          @default("unfulfilled")
  trackingEvents TrackingEvent[]
}

model TrackingEvent {
  id         String   @id @default(cuid())
  shipmentId String
  shipment   Shipment @relation(fields: [shipmentId], references: [id], onDelete: Cascade)
  status     String
  label      String
  source     String   @default("admin")
  at         DateTime @default(now())
}

model Quote {
  id        String   @id @default(cuid())
  name      String
  email     String
  phone     String   @default("")
  details   String
  status    String   @default("new")
  createdAt DateTime @default(now())
}

model Message {
  id        String   @id @default(cuid())
  name      String
  email     String
  phone     String   @default("")
  message   String
  status    String   @default("new")
  createdAt DateTime @default(now())
}

model Invoice {
  id               String        @id @default(cuid())
  number           String        @unique
  type             InvoiceType   @default(invoice)
  source           InvoiceSource @default(order)
  orderId          String?
  order            Order?        @relation(fields: [orderId], references: [id])
  orderNumber      String        @default("")
  userId           String?
  date             DateTime      @default(now())
  dueDate          DateTime?
  subtotalCents    Int
  discountCents    Int           @default(0)
  shippingCents    Int           @default(0)
  taxCents         Int           @default(0)
  taxLabel         String        @default("")
  taxRate          Float         @default(0)
  totalCents       Int
  currency         String        @default("cad")
  paymentStatus    String        @default("unpaid")
  transactionRef   String        @default("")
  notes            String        @default("")
  snapshot         Json
  file             String
  bytes            Int           @default(0)
  createdBy        String        @default("system")
  providerRefundId String        @default("")
}

model Payment {
  id            String   @id @default(cuid())
  orderId       String
  order         Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)
  intentId      String
  status        String
  amountCents   Int
  refundedCents Int      @default(0)
  outcome       String   @default("")
  lastError     String   @default("")
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt
}

model PaymentIntent {
  id              String   @id
  orderId         String?
  order           Order?   @relation(fields: [orderId], references: [id])
  amountCents     Int
  currency        String   @default("cad")
  customerId      String   @default("")
  status          String
  metadata        Json
  sandbox         Boolean  @default(false)
  paymentMethodId String   @default("")
  lastError       String   @default("")
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
}

model SetupIntent {
  id         String   @id
  userId     String
  customerId String
  status     String
  sandbox    Boolean  @default(false)
  createdAt  DateTime @default(now())
}

model WebhookEvent {
  id         String   @id
  type       String
  receivedAt DateTime @default(now())
  processed  Boolean  @default(false)
  outcome    String   @default("")
}

model AuditLog {
  id       String   @id @default(cuid())
  at       DateTime @default(now())
  actor    String
  actorId  String   @default("")
  role     String   @default("")
  action   String
  target   String   @default("")
  targetId String   @default("")
  ip       String   @default("")
  meta     Json?
}
```

- [ ] **Step 3: Format and validate the schema**

```bash
npx prisma format
```

Expected: no errors; the command reports the file is valid.

- [ ] **Step 4: Run the first migration (Postgres must already be running from Task 6)**

```bash
docker compose up -d
npx prisma migrate dev --name init
```

Expected: output ends with `Your database is now in sync with your schema.` and a new `prisma/migrations/<timestamp>_init/` directory is created.

- [ ] **Step 5: Commit**

```bash
git add prisma package.json package-lock.json
git commit -m "Add full Prisma schema and run initial migration"
```

---

### Task 8: Write and wire up the seed script

**Files:**

- Create: `prisma/seed.ts`
- Modify: `package.json` (add `prisma.seed` config)

- [ ] **Step 1: Install `tsx` to run the TypeScript seed script**

```bash
npm install -D tsx
```

- [ ] **Step 2: Add the Prisma seed config to `package.json`**

```json
"prisma": {
  "seed": "tsx prisma/seed.ts"
}
```

(Add this as a top-level key in `package.json`, alongside `scripts`/`dependencies`.)

- [ ] **Step 3: Write `prisma/seed.ts`**

```typescript
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();

type LegacyProduct = {
  id: string;
  n: string;
  cat: string;
  pr: number;
  ic?: string;
  img?: string;
  d?: string;
  stock: number;
};

type LegacyDb = {
  settings: Record<string, unknown>;
  products: LegacyProduct[];
};

function loadLegacyDb(): LegacyDb {
  const file = path.join(process.cwd(), "legacy", "data", "db.json");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

async function main() {
  const legacy = loadLegacyDb();
  const s = legacy.settings;

  await prisma.settings.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      name: String(s.name ?? "Joneli Industries Inc."),
      logo: String(s.logo ?? ""),
      heroImg: String(s.heroImg ?? ""),
      hero: String(s.hero ?? ""),
      tag: String(s.tag ?? ""),
      about: String(s.about ?? ""),
      email: String(s.email ?? ""),
      phone: String(s.phone ?? ""),
      shopEmail: String(s.shopEmail ?? ""),
      shopPhone: String(s.shopPhone ?? ""),
      addr: String(s.addr ?? ""),
      hours: String(s.hours ?? ""),
      cur: String(s.cur ?? "$"),
      currencyCode: String(s.currencyCode ?? "cad"),
      whatsapp: String(s.whatsapp ?? ""),
      gaId: String(s.gaId ?? ""),
      bank: String(s.bank ?? ""),
      legalName: String(s.legalName ?? ""),
      legalAddr: String(s.legalAddr ?? ""),
      gstNumber: String(s.gstNumber ?? ""),
      invoicePrefix: String(s.invoicePrefix ?? "JNL"),
      invoiceRetentionYears: Number(s.invoiceRetentionYears ?? 7),
      lowStockThreshold: Number(s.lowStockThreshold ?? 5),
      tax: (s.tax ?? {}) as object,
      shipping: (s.shipping ?? {}) as object,
      carousel: (s.carousel ?? []) as object,
      views: (s.views ?? {}) as object,
    },
    update: {},
  });

  for (const p of legacy.products) {
    await prisma.product.upsert({
      where: { sku: p.id.toUpperCase() },
      create: {
        sku: p.id.toUpperCase(),
        name: p.n,
        category: p.cat,
        priceCents: Math.round(p.pr * 100),
        icon: p.ic ?? "",
        image: p.img ?? "",
        description: p.d ?? "",
        stock: p.stock,
      },
      update: {},
    });
  }

  console.log(`Seeded settings and ${legacy.products.length} products.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
```

- [ ] **Step 4: Run the seed**

```bash
npx prisma db seed
```

Expected: output ends with `Seeded settings and 3 products.`

- [ ] **Step 5: Confirm the data landed, via Prisma Studio**

```bash
npx prisma studio
```

Open the printed URL in a browser, confirm one row in `Settings` (name "Joneli Industries Inc.") and three rows in `Product` (`P1`/`P2`/`P3` skus), then stop the process with `Ctrl+C`.

- [ ] **Step 6: Commit**

```bash
git add prisma package.json package-lock.json
git commit -m "Add seed script importing legacy/data/db.json into Postgres"
```

---

### Task 9: Add the Prisma client singleton and settings DAL module

**Files:**

- Create: `lib/prisma.ts`
- Create: `lib/dal/settings.ts`

- [ ] **Step 1: Write `lib/prisma.ts`**

```typescript
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
```

- [ ] **Step 2: Write `lib/dal/settings.ts`**

```typescript
import { prisma } from "../prisma";

export type HeaderSettings = {
  name: string;
  logo: string;
};

export async function getSettingsForHeader(): Promise<HeaderSettings> {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  return {
    name: settings?.name ?? "Joneli Industries Inc.",
    logo: settings?.logo ?? "/img/logo.jpg",
  };
}
```

No component outside `lib/dal/` is allowed to import `lib/prisma.ts` directly — every later phase's DAL module follows this same two-file pattern (a `prisma.ts` import plus typed, purpose-named query functions).

- [ ] **Step 3: Verify it compiles**

```bash
npx tsc --noEmit
```

Expected: no output, exit code 0.

- [ ] **Step 4: Commit**

```bash
git add lib/prisma.ts lib/dal/settings.ts
git commit -m "Add Prisma client singleton and settings DAL module"
```

---

### Task 10: Build the theme toggle (no-flash dark mode)

**Files:**

- Create: `components/layout/theme-toggle.tsx`

- [ ] **Step 1: Write `components/layout/theme-toggle.tsx`**

```tsx
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const current = document.documentElement.getAttribute("data-theme");
    if (current === "dark" || current === "light") {
      setTheme(current);
    } else {
      setTheme(window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    }
  }, []);

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("theme", next);
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      aria-pressed={theme === "dark"}
      onClick={toggle}
    >
      {theme === "dark" ? "☀" : "🌙"}
    </Button>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both commands exit 0 with no errors.

- [ ] **Step 3: Commit**

```bash
git add components/layout/theme-toggle.tsx
git commit -m "Add theme toggle client component"
```

---

### Task 11: Build the mobile menu

**Files:**

- Create: `components/layout/mobile-menu.tsx`

- [ ] **Step 1: Write `components/layout/mobile-menu.tsx`**

```tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export type NavLink = { href: string; label: string };

export function MobileMenu({ links }: { links: NavLink[] }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative md:hidden">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Menu"
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen((v) => !v)}
      >
        ☰
      </Button>
      {open && (
        <ul
          id="mobile-menu"
          className="absolute right-0 top-full z-10 flex w-48 flex-col gap-2 rounded-md border border-[var(--color-jnl-line)] bg-[var(--color-jnl-navy)] p-4 text-white"
        >
          {links.map((link) => (
            <li key={link.href}>
              <Link href={link.href} onClick={() => setOpen(false)}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both commands exit 0 with no errors.

- [ ] **Step 3: Commit**

```bash
git add components/layout/mobile-menu.tsx
git commit -m "Add mobile menu client component"
```

---

### Task 12: Build the header, footer, root layout, and home page

**Files:**

- Create: `components/layout/header.tsx`
- Create: `components/layout/footer.tsx`
- Modify: `app/layout.tsx`
- Modify: `app/page.tsx`

- [ ] **Step 1: Write `components/layout/header.tsx`**

```tsx
import Link from "next/link";
import { getSettingsForHeader } from "@/lib/dal/settings";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { MobileMenu, type NavLink } from "@/components/layout/mobile-menu";

const NAV_LINKS: NavLink[] = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/engineering", label: "Project Engineering" },
  { href: "/shop", label: "JNL Shop" },
  { href: "/account", label: "Account" },
  { href: "/contact", label: "Contact" },
];

export async function Header() {
  const settings = await getSettingsForHeader();

  return (
    <header className="border-b border-[var(--color-jnl-line)] bg-[var(--color-jnl-navy)] text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="font-semibold">
          {settings.name}
        </Link>
        <nav className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="text-sm">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <MobileMenu links={NAV_LINKS} />
        </div>
      </div>
    </header>
  );
}
```

- [ ] **Step 2: Write `components/layout/footer.tsx`**

```tsx
import { getSettingsForHeader } from "@/lib/dal/settings";

export async function Footer() {
  const settings = await getSettingsForHeader();

  return (
    <footer className="border-t border-[var(--color-jnl-line)] bg-[var(--color-jnl-navy)] text-white">
      <div className="mx-auto max-w-6xl px-4 py-8 text-sm">
        <p className="font-semibold">{settings.name}</p>
        <p className="mt-2 text-[var(--color-jnl-muted)]">
          © {new Date().getFullYear()} {settings.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
```

- [ ] **Step 3: Replace `app/layout.tsx`**

```tsx
import type { Metadata } from "next";
import "./globals.css";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";

const THEME_INIT_SCRIPT = `
try {
  var t = localStorage.getItem('theme');
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch (e) {}
`;

export const metadata: Metadata = {
  title: "Joneli Industries Inc.",
  description: "Project engineering, distribution and procurement.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <Header />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
```

- [ ] **Step 4: Replace `app/page.tsx`**

```tsx
export default function Home() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="text-2xl font-semibold">Foundation scaffold ready.</h1>
    </div>
  );
}
```

- [ ] **Step 5: Verify in the browser**

```bash
npm run build
npm run dev &
sleep 2
curl -s http://localhost:3000 | grep -o 'Joneli Industries Inc\.'
kill %1
```

Expected: `npm run build` ends with `Compiled successfully`; the `curl` output prints `Joneli Industries Inc.` (confirms the header/footer rendered with data from the DAL → Prisma → seeded Postgres row). Separately, open `http://localhost:3000` in a browser and click the theme toggle: the page should switch between light and dark palettes with no flash on reload, and the mobile menu button should open/close the nav list below 768px width.

- [ ] **Step 6: Commit**

```bash
git add components/layout/header.tsx components/layout/footer.tsx app/layout.tsx app/page.tsx
git commit -m "Add header, footer, root layout and home page wired to the DAL"
```

---

### Task 13: Add root error and not-found boundaries

**Files:**

- Create: `app/error.tsx`
- Create: `app/not-found.tsx`

- [ ] **Step 1: Write `app/error.tsx`**

```tsx
"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Something went wrong.</h1>
      <button type="button" onClick={() => reset()} className="mt-4 underline">
        Try again
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Write `app/not-found.tsx`**

```tsx
export default function NotFound() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Page not found.</h1>
    </div>
  );
}
```

- [ ] **Step 3: Verify the 404 boundary renders**

```bash
npm run build
npm run dev &
sleep 2
curl -s http://localhost:3000/this-route-does-not-exist | grep -o 'Page not found\.'
kill %1
```

Expected: `npm run build` ends with `Compiled successfully`; the `curl` output prints `Page not found.`

- [ ] **Step 4: Commit**

```bash
git add app/error.tsx app/not-found.tsx
git commit -m "Add root error and not-found boundaries"
```

---

### Task 14: Final verification against the Definition of Done

No new files — this task only re-verifies everything built in Tasks 1–13 together, end to end.

- [ ] **Step 1: Clean dev server check**

```bash
npm run dev &
sleep 2
curl -s http://localhost:3000 | grep -o 'Joneli Industries Inc\.'
kill %1
```

Expected: prints `Joneli Industries Inc.`, no errors in the terminal output.

- [ ] **Step 2: Lint clean**

```bash
npm run lint
```

Expected: exit 0, no errors.

- [ ] **Step 3: Postgres up and seeded**

```bash
docker compose up -d
sleep 3
docker compose ps
npx prisma migrate deploy
npx prisma db seed
```

Expected: `postgres` shows `healthy`; migrate/seed both exit 0.

- [ ] **Step 4: Confirm legacy app is untouched and still runs**

```bash
cd legacy
npm start &
sleep 2
curl -s http://localhost:3000 | grep -o '<title>[^<]*</title>'
kill %1
cd ..
```

Expected: prints the legacy site's `<title>` tag, confirming `legacy/` was not modified by any of the preceding tasks and still boots independently.

No commit for this task — it only confirms prior commits are correct. If any check fails, go back to the relevant task and fix it before considering Foundation complete.
