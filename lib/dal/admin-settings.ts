import { prisma } from "../prisma";
import type { ShippingConfig } from "../shipping";

export type CarouselSlide = { img: string; title: string; text: string };
export type TaxRate = { code: string; label: string; rate: number };

export type AdminSettingsView = {
  name: string;
  tag: string;
  hero: string;
  about: string;
  email: string;
  phone: string;
  shopEmail: string;
  shopPhone: string;
  addr: string;
  hours: string;
  whatsapp: string;
  logo: string;
  heroImg: string;
  gaId: string;
  carousel: CarouselSlide[];
  shipping: ShippingConfig;
  onShippingTax: boolean;
  taxRates: TaxRate[];
  cur: string;
  currencyCode: string;
  invoicePrefix: string;
  invoiceRetentionYears: number;
  legalName: string;
  legalAddr: string;
  gstNumber: string;
  bank: string;
  lowStockThreshold: number;
};

const DEFAULT_SHIPPING: ShippingConfig = {
  freeOverCents: 50000,
  perKgCents: 0,
  maxWeightKg: 500,
  zones: [],
  methods: [{ id: "standard", label: "Standard shipping", days: "3-5 business days", multiplier: 1 }],
};

type SettingsRow = Awaited<ReturnType<typeof prisma.settings.findUnique>>;

function toView(settings: SettingsRow): AdminSettingsView {
  const shipping = (settings?.shipping as unknown as ShippingConfig) ?? DEFAULT_SHIPPING;
  const tax =
    (settings?.tax as { onShipping?: boolean; rates?: Record<string, { rate: number; label: string }> } | null) ??
    {};
  const taxRates: TaxRate[] = Object.entries(tax.rates ?? {}).map(([code, v]) => ({
    code,
    label: v.label,
    rate: v.rate,
  }));

  return {
    name: settings?.name ?? "Joneli Industries Inc.",
    tag: settings?.tag ?? "",
    hero: settings?.hero ?? "",
    about: settings?.about ?? "",
    email: settings?.email ?? "",
    phone: settings?.phone ?? "",
    shopEmail: settings?.shopEmail ?? "",
    shopPhone: settings?.shopPhone ?? "",
    addr: settings?.addr ?? "",
    hours: settings?.hours ?? "",
    whatsapp: settings?.whatsapp ?? "",
    logo: settings?.logo ?? "",
    heroImg: settings?.heroImg ?? "",
    gaId: settings?.gaId ?? "",
    carousel: (settings?.carousel as CarouselSlide[] | null) ?? [],
    shipping,
    onShippingTax: tax.onShipping !== false,
    taxRates,
    cur: settings?.cur ?? "$",
    currencyCode: settings?.currencyCode ?? "cad",
    invoicePrefix: settings?.invoicePrefix ?? "JNL",
    invoiceRetentionYears: settings?.invoiceRetentionYears ?? 7,
    legalName: settings?.legalName ?? "",
    legalAddr: settings?.legalAddr ?? "",
    gstNumber: settings?.gstNumber ?? "",
    bank: settings?.bank ?? "",
    lowStockThreshold: settings?.lowStockThreshold ?? 5,
  };
}

export async function getAdminSettings(): Promise<AdminSettingsView> {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  return toView(settings);
}

export type AdminSettingsInput = Partial<{
  name: string;
  tag: string;
  hero: string;
  about: string;
  email: string;
  phone: string;
  shopEmail: string;
  shopPhone: string;
  addr: string;
  hours: string;
  whatsapp: string;
  logo: string;
  heroImg: string;
  gaId: string;
  carousel: CarouselSlide[];
  freeOverCents: number;
  perKgCents: number;
  maxWeightKg: number;
  zones: ShippingConfig["zones"];
  methods: ShippingConfig["methods"];
  onShippingTax: boolean;
  taxRates: TaxRate[];
  cur: string;
  currencyCode: string;
  invoicePrefix: string;
  invoiceRetentionYears: number;
  legalName: string;
  legalAddr: string;
  gstNumber: string;
  bank: string;
  lowStockThreshold: number;
}>;

const SCALAR_KEYS = [
  "name",
  "tag",
  "hero",
  "about",
  "email",
  "phone",
  "shopEmail",
  "shopPhone",
  "addr",
  "hours",
  "whatsapp",
  "logo",
  "heroImg",
  "gaId",
  "cur",
  "currencyCode",
  "invoicePrefix",
  "invoiceRetentionYears",
  "legalName",
  "legalAddr",
  "gstNumber",
  "bank",
  "lowStockThreshold",
] as const;

// Only the fields present in `input` are written -- omitting a field always
// means "leave it alone," matching the same discipline already used by
// upsertAdminProduct. `shipping`/`tax` are stored as single JSON blobs, so a
// partial shipping/tax field is merged onto the *current* blob before
// writing, never written as a bare partial object (which would wipe out
// whatever fields of that blob weren't part of this particular update).
export async function updateAdminSettings(input: AdminSettingsInput): Promise<AdminSettingsView> {
  const existing = await prisma.settings.findUnique({ where: { id: 1 } });
  const current = toView(existing);
  const data: Record<string, unknown> = {};

  for (const key of SCALAR_KEYS) {
    if (input[key] !== undefined) data[key] = input[key];
  }

  if (input.carousel !== undefined) data.carousel = input.carousel;

  const shippingChanged =
    input.freeOverCents !== undefined ||
    input.perKgCents !== undefined ||
    input.maxWeightKg !== undefined ||
    input.zones !== undefined ||
    input.methods !== undefined;
  if (shippingChanged) {
    data.shipping = {
      freeOverCents: input.freeOverCents ?? current.shipping.freeOverCents,
      perKgCents: input.perKgCents ?? current.shipping.perKgCents,
      maxWeightKg: input.maxWeightKg ?? current.shipping.maxWeightKg,
      zones: input.zones ?? current.shipping.zones,
      methods: input.methods ?? current.shipping.methods,
    };
  }

  const taxChanged = input.onShippingTax !== undefined || input.taxRates !== undefined;
  if (taxChanged) {
    const rates = input.taxRates ?? current.taxRates;
    data.tax = {
      onShipping: input.onShippingTax ?? current.onShippingTax,
      rates: Object.fromEntries(rates.map((r) => [r.code, { label: r.label, rate: r.rate }])),
    };
  }

  if (existing) {
    const updated = await prisma.settings.update({ where: { id: 1 }, data });
    return toView(updated);
  }

  const created = await prisma.settings.create({
    data: {
      id: 1,
      name: (data.name as string) ?? "Joneli Industries Inc.",
      tax: data.tax ?? { onShipping: true, rates: {} },
      shipping: data.shipping ?? DEFAULT_SHIPPING,
      carousel: data.carousel ?? [],
      ...data,
    },
  });
  return toView(created);
}