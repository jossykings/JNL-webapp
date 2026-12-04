import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

const prisma = new PrismaClient();

type LegacyProduct = {
  id: string;
  sku: string;
  n: string;
  cat: string;
  pr: number;
  ic?: string;
  img?: string;
  d?: string;
  stock: number;
  weightKg?: number;
  active?: boolean;
};

type LegacyUser = {
  id: string;
  name: string;
  email: string;
  pw: string;
  date?: string;
  tv?: number;
};

type LegacyCartItem = { id: string; qty: number };
type LegacyCart = { userId: string; items: LegacyCartItem[]; updated?: string };

type LegacyQuote = {
  id: string;
  date?: string;
  name: string;
  email?: string;
  phone?: string;
  company?: string;
  service?: string;
  province?: string;
  timeline?: string;
  details: string;
  status?: string;
};

type LegacyMessage = {
  id: string;
  date?: string;
  name: string;
  email: string;
  phone?: string;
  message: string;
  status?: string;
};

type LegacyAuditEntry = {
  id: string;
  at: string;
  actor: string;
  actorId?: string;
  role?: string;
  action: string;
  target?: string;
  targetId?: string;
  ip?: string;
  meta?: Record<string, unknown>;
};

type LegacyNotification = {
  id: string;
  at: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  orderId?: string;
  read?: boolean;
};

type LegacyDb = {
  settings: Record<string, unknown>;
  products: LegacyProduct[];
  users: LegacyUser[];
  carts: LegacyCart[];
  quotes: LegacyQuote[];
  messages: LegacyMessage[];
  audit: LegacyAuditEntry[];
  notifications: LegacyNotification[];
  counters: Record<string, number>;
  // Present in legacy/data/db.json but intentionally not migrated here --
  // see the comment above seedLegacyCollections() for why.
  orders: unknown[];
  projects: unknown[];
  staff: unknown[];
  discounts: unknown[];
  payments: unknown[];
  refunds: unknown[];
  invoices: unknown[];
  webhookEvents: unknown[];
  paymentIntents: unknown[];
  setupIntents: unknown[];
  shipments: unknown[];
  trackingEvents: unknown[];
};

function loadLegacyDb(): LegacyDb {
  const file = path.join(process.cwd(), "legacy", "data", "db.json");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

async function seedSettings(legacy: LegacyDb): Promise<void> {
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
}

// Bootstraps the one real admin account the app needs to exist before anyone
// can sign in to /admin at all -- this replaces the old env-var master
// password entirely (see app/api/admin/login/route.ts: there is no
// password-less or env-compared login path anymore, only a real Staff row
// looked up by email). ADMIN_EMAIL/ADMIN_PASSWORD are read *only* here, at
// seed time, never at request time.
async function seedAdmin(): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn(
      "Skipping admin seed: set ADMIN_EMAIL and ADMIN_PASSWORD in .env to create the first admin account."
    );
    return;
  }

  await prisma.staff.upsert({
    where: { email },
    create: {
      name: "Super admin",
      email,
      passwordHash: hashPassword(password),
      role: "super",
    },
    // Never overwrite an existing account's password/role from re-running
    // the seed -- that would silently reset a password someone changed
    // through the app. Re-run with a different ADMIN_EMAIL to add another
    // account instead.
    update: {},
  });
}

async function seedProducts(legacy: LegacyDb): Promise<Map<string, string>> {
  const skuByLegacyId = new Map<string, string>();
  for (const p of legacy.products) {
    const sku = p.sku || p.id.toUpperCase();
    skuByLegacyId.set(p.id, sku);
    await prisma.product.upsert({
      where: { sku },
      create: {
        sku,
        name: p.n,
        category: p.cat,
        priceCents: Math.round(p.pr * 100),
        icon: p.ic ?? "",
        image: p.img ?? "",
        description: p.d ?? "",
        stock: p.stock,
        weightKg: p.weightKg ?? 1,
        active: p.active ?? true,
      },
      update: {},
    });
  }
  return skuByLegacyId;
}

async function seedUsers(legacy: LegacyDb): Promise<Set<string>> {
  const seededIds = new Set<string>();
  for (const u of legacy.users) {
    // Preserves the legacy id (rather than letting Prisma mint a new cuid)
    // because carts/notifications/audit rows below reference customers by
    // this exact id.
    await prisma.user.upsert({
      where: { id: u.id },
      create: {
        id: u.id,
        name: u.name,
        email: u.email,
        // Legacy's hashPw(p) = salt + ':' + scryptSync(p, salt, 64).toString('hex')
        // is byte-for-byte the same scheme as lib/auth/password.ts's
        // hashPassword() (same salt length, same scrypt params, same
        // "salt:derived" encoding) -- carried over as-is, so migrated users
        // keep their existing password.
        passwordHash: u.pw,
        tokenVersion: u.tv ?? 0,
        createdAt: u.date ? new Date(u.date) : undefined,
      },
      update: {},
    });
    seededIds.add(u.id);
  }
  return seededIds;
}

async function seedCarts(legacy: LegacyDb, skuByLegacyId: Map<string, string>, userIds: Set<string>): Promise<void> {
  for (const c of legacy.carts) {
    if (!userIds.has(c.userId)) {
      console.warn(`Skipping legacy cart for unknown user ${c.userId}`);
      continue;
    }

    const cart = await prisma.cart.upsert({
      where: { userId: c.userId },
      create: { userId: c.userId, updatedAt: c.updated ? new Date(c.updated) : undefined },
      update: {},
    });

    for (const item of c.items) {
      const sku = skuByLegacyId.get(item.id);
      if (!sku) {
        console.warn(`Skipping legacy cart item referencing unknown product ${item.id}`);
        continue;
      }
      const product = await prisma.product.findUnique({ where: { sku } });
      if (!product) continue;

      const existing = await prisma.cartItem.findFirst({
        where: { cartId: cart.id, productId: product.id },
      });
      if (existing) continue;
      await prisma.cartItem.create({
        data: { cartId: cart.id, productId: product.id, qty: item.qty },
      });
    }
  }
}

async function seedQuotes(legacy: LegacyDb): Promise<void> {
  for (const q of legacy.quotes) {
    await prisma.quote.upsert({
      where: { id: q.id },
      create: {
        id: q.id,
        name: q.name,
        email: q.email ?? "",
        phone: q.phone ?? "",
        company: q.company ?? "",
        service: q.service ?? "",
        province: q.province ?? "",
        timeline: q.timeline ?? "",
        details: q.details,
        status: q.status ?? "new",
        createdAt: q.date ? new Date(q.date) : undefined,
      },
      update: {},
    });
  }
}

async function seedMessages(legacy: LegacyDb): Promise<void> {
  for (const m of legacy.messages) {
    await prisma.message.upsert({
      where: { id: m.id },
      create: {
        id: m.id,
        name: m.name,
        email: m.email,
        phone: m.phone ?? "",
        message: m.message,
        status: m.status ?? "new",
        createdAt: m.date ? new Date(m.date) : undefined,
      },
      update: {},
    });
  }
}

async function seedAuditLogs(legacy: LegacyDb): Promise<void> {
  for (const a of legacy.audit) {
    await prisma.auditLog.upsert({
      where: { id: a.id },
      create: {
        id: a.id,
        at: new Date(a.at),
        actor: a.actor,
        actorId: a.actorId ?? "",
        role: a.role ?? "",
        action: a.action,
        target: a.target ?? "",
        targetId: a.targetId ?? "",
        ip: a.ip ?? "",
        meta: (a.meta ?? undefined) as object | undefined,
      },
      update: {},
    });
  }
}

async function seedNotifications(legacy: LegacyDb, userIds: Set<string>): Promise<number> {
  let skipped = 0;
  let seeded = 0;
  for (const n of legacy.notifications) {
    if (!userIds.has(n.userId)) {
      skipped++;
      continue;
    }
    await prisma.notification.upsert({
      where: { id: n.id },
      create: {
        id: n.id,
        userId: n.userId,
        type: n.type,
        title: n.title,
        body: n.body,
        orderId: n.orderId ?? null,
        read: n.read ?? false,
        createdAt: new Date(n.at),
      },
      update: {},
    });
    seeded++;
  }
  if (skipped > 0) {
    console.warn(
      `Skipped ${skipped} legacy notification(s) referencing users not present in legacy.users (stale fixture data from deleted demo accounts).`
    );
  }
  return seeded;
}

async function seedCounters(legacy: LegacyDb): Promise<void> {
  for (const [key, value] of Object.entries(legacy.counters ?? {})) {
    await prisma.counter.upsert({
      where: { key },
      create: { key, value },
      update: {},
    });
  }
}

// legacy.orders (and everything that hangs off an order: lines, events,
// refunds, shipments, tracking events, payments, invoices, paymentIntents,
// setupIntents, webhookEvents) is migrated here as a no-op by design, not
// an oversight: legacy/data/db.json's `orders` array is empty, this app
// already has its own complete, tested order-creation pipeline
// (lib/orders/create.ts) that produces these same tables correctly for new
// orders, and writing untested mapping code for a dozen interrelated
// tables with zero sample rows to validate against would be pure risk with
// no payoff. legacy.discounts has no corresponding Prisma model at all
// (order.discountCents/discountCode exist on the schema but nothing sets
// them anywhere in this migration -- confirmed dead in earlier phases) and
// legacy.staff/legacy.projects are empty too (staff is superseded by
// seedAdmin() above; nothing seeds Project yet since no admin UI writes to
// it). If any of these ever gain real legacy rows, extend this seed then,
// against real data.
function logSkippedLegacyCollections(legacy: LegacyDb): void {
  const empty = [
    ["orders", legacy.orders],
    ["projects", legacy.projects],
    ["staff", legacy.staff],
    ["discounts", legacy.discounts],
    ["payments", legacy.payments],
    ["refunds", legacy.refunds],
    ["invoices", legacy.invoices],
    ["webhookEvents", legacy.webhookEvents],
    ["paymentIntents", legacy.paymentIntents],
    ["setupIntents", legacy.setupIntents],
    ["shipments", legacy.shipments],
    ["trackingEvents", legacy.trackingEvents],
  ] as const;
  const nonEmpty = empty.filter(([, rows]) => rows.length > 0);
  if (nonEmpty.length > 0) {
    console.warn(
      `Not migrated (no mapping written -- see comment above this function): ${nonEmpty
        .map(([name, rows]) => `${name} (${rows.length})`)
        .join(", ")}`
    );
  }
}

async function main() {
  const legacy = loadLegacyDb();

  await seedSettings(legacy);
  await seedAdmin();
  const skuByLegacyId = await seedProducts(legacy);
  const userIds = await seedUsers(legacy);
  await seedCarts(legacy, skuByLegacyId, userIds);
  await seedQuotes(legacy);
  await seedMessages(legacy);
  await seedAuditLogs(legacy);
  const notificationsSeeded = await seedNotifications(legacy, userIds);
  await seedCounters(legacy);
  logSkippedLegacyCollections(legacy);

  console.log(
    `Seeded settings, ${legacy.products.length} products, ${legacy.users.length} users, ${legacy.carts.length} carts, ${legacy.quotes.length} quotes, ${legacy.messages.length} messages, ${legacy.audit.length} audit log entries, ${notificationsSeeded}/${legacy.notifications.length} notifications, and ${Object.keys(legacy.counters ?? {}).length} counters.`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
