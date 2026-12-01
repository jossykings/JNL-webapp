import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";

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
    const sku = p.sku || p.id.toUpperCase();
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
