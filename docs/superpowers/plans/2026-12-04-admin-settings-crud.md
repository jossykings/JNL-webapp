# Admin Platform Settings CRUD Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give admins a full read/update UI over the singleton `Settings` row — general info, contact/hours, branding, the shop carousel, shipping zones/methods, tax rates, and invoicing fields.

**Architecture:** A `lib/dal/admin-settings.ts` DAL exposes `getAdminSettings()`/`updateAdminSettings()` following the same "only fields present in the input are written" discipline as `upsertAdminProduct`. Because `Settings.shipping` and `Settings.tax` are each a single JSON column (not separate relational fields), a partial update of e.g. `freeOverCents` reads the current blob, merges in just the changed keys, and writes the whole blob back — it can't be a Prisma partial-column update. A staff-gated `GET`/`PATCH /api/admin/settings` route wraps the DAL, and a sectioned `SettingsForm` (general/contact/branding/carousel/shipping/tax/invoicing) at `/admin/settings` — a new tab in the admin dashboard — edits everything in one submit. Branding/carousel images reuse the `CloudinaryImageUpload` component from the Cloudinary plan, so **this plan must land after that one**.

**Tech Stack:** Next.js 16 App Router, Prisma (JSON columns), Zod, Vitest.

**Test convention note:** DAL functions and Zod schemas get real Vitest coverage (matching `lib/dal/admin-products.test.ts`'s style); the route handler and the form component are not unit-tested — this codebase has no route-handler tests and no component tests anywhere (confirmed while planning the Cloudinary spec), so those are verified manually in Task 5.

---

## Task 1: DAL and validation schema (TDD)

**Files:**
- Create: `lib/validations/admin-settings.ts`
- Create: `lib/validations/admin-settings.test.ts`
- Create: `lib/dal/admin-settings.ts`
- Create: `lib/dal/admin-settings.test.ts`

- [ ] **Step 1: Write the failing validation-schema tests**

Create `lib/validations/admin-settings.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { settingsUpdateSchema } from "./admin-settings";

describe("settingsUpdateSchema", () => {
  it("rejects a tax rate row missing a code", () => {
    const result = settingsUpdateSchema.safeParse({
      taxRates: [{ code: "", label: "HST", rate: 0.13 }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a shipping zone with an empty prefixes list", () => {
    const result = settingsUpdateSchema.safeParse({
      zones: [{ id: "on", label: "Ontario", prefixes: [], cents: 1500 }],
    });
    expect(result.success).toBe(false);
  });

  it("accepts a well-formed partial update", () => {
    const result = settingsUpdateSchema.safeParse({
      name: "New Name",
      zones: [{ id: "on", label: "Ontario", prefixes: ["M", "L"], cents: 1500 }],
    });
    expect(result.success).toBe(true);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run lib/validations/admin-settings.test.ts`
Expected: FAIL — `lib/validations/admin-settings.ts` does not exist yet.

- [ ] **Step 3: Implement the validation schema**

Create `lib/validations/admin-settings.ts`:

```ts
import { z } from "zod";

const carouselSlideSchema = z.object({
  img: z.string().max(500),
  title: z.string().trim().max(100),
  text: z.string().trim().max(300),
});

const shippingZoneSchema = z.object({
  id: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(100),
  prefixes: z.array(z.string().trim().min(1).max(10)).min(1),
  cents: z.coerce.number().int().min(0),
});

const shippingMethodSchema = z.object({
  id: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(100),
  days: z.string().trim().min(1).max(60),
  multiplier: z.coerce.number().min(0),
});

const taxRateSchema = z.object({
  code: z.string().trim().min(1).max(10),
  label: z.string().trim().min(1).max(60),
  rate: z.coerce.number().min(0).max(1),
});

export const settingsUpdateSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  tag: z.string().trim().max(150).optional(),
  hero: z.string().trim().max(300).optional(),
  about: z.string().trim().max(2000).optional(),

  email: z.string().trim().max(150).optional(),
  phone: z.string().trim().max(40).optional(),
  shopEmail: z.string().trim().max(150).optional(),
  shopPhone: z.string().trim().max(40).optional(),
  addr: z.string().trim().max(300).optional(),
  hours: z.string().trim().max(200).optional(),
  whatsapp: z.string().trim().max(40).optional(),

  logo: z.string().trim().max(500).optional(),
  heroImg: z.string().trim().max(500).optional(),
  gaId: z.string().trim().max(60).optional(),

  carousel: z.array(carouselSlideSchema).optional(),

  freeOverCents: z.coerce.number().int().min(0).optional(),
  perKgCents: z.coerce.number().int().min(0).optional(),
  maxWeightKg: z.coerce.number().min(0).optional(),
  zones: z.array(shippingZoneSchema).optional(),
  methods: z.array(shippingMethodSchema).min(1).optional(),

  onShippingTax: z.boolean().optional(),
  taxRates: z.array(taxRateSchema).optional(),

  cur: z.string().trim().max(5).optional(),
  currencyCode: z.string().trim().toLowerCase().max(5).optional(),
  invoicePrefix: z.string().trim().max(20).optional(),
  invoiceRetentionYears: z.coerce.number().int().min(1).optional(),
  legalName: z.string().trim().max(150).optional(),
  legalAddr: z.string().trim().max(300).optional(),
  gstNumber: z.string().trim().max(40).optional(),
  bank: z.string().trim().max(300).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
});

export type SettingsUpdateInput = z.infer<typeof settingsUpdateSchema>;
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run lib/validations/admin-settings.test.ts`
Expected: PASS, all 3 assertions green.

- [ ] **Step 5: Write the failing DAL tests**

Create `lib/dal/admin-settings.test.ts`:

```ts
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { getAdminSettings, updateAdminSettings } from "./admin-settings";

describe("admin settings DAL", () => {
  let original: Awaited<ReturnType<typeof prisma.settings.findUnique>>;

  beforeAll(async () => {
    original = await prisma.settings.findUnique({ where: { id: 1 } });
  });

  afterAll(async () => {
    if (original) {
      await prisma.settings.upsert({
        where: { id: 1 },
        create: original,
        update: original,
      });
    }
  });

  it("only writes the fields present in a partial update", async () => {
    const before = await getAdminSettings();
    await updateAdminSettings({ name: "Updated Test Name" });
    const after = await getAdminSettings();
    expect(after.name).toBe("Updated Test Name");
    expect(after.email).toBe(before.email);
    expect(after.legalName).toBe(before.legalName);
  });

  it("merges a partial shipping update onto the existing shipping blob rather than replacing it", async () => {
    const before = await getAdminSettings();
    await updateAdminSettings({ freeOverCents: 12345 });
    const after = await getAdminSettings();
    expect(after.shipping.freeOverCents).toBe(12345);
    expect(after.shipping.methods).toEqual(before.shipping.methods);
    expect(after.shipping.zones).toEqual(before.shipping.zones);
  });

  it("merges a partial tax update onto the existing tax blob rather than replacing it", async () => {
    await updateAdminSettings({ taxRates: [{ code: "ON", label: "HST", rate: 0.13 }] });
    const after = await getAdminSettings();
    expect(after.taxRates).toEqual([{ code: "ON", label: "HST", rate: 0.13 }]);

    await updateAdminSettings({ onShippingTax: false });
    const afterTwo = await getAdminSettings();
    expect(afterTwo.onShippingTax).toBe(false);
    expect(afterTwo.taxRates).toEqual([{ code: "ON", label: "HST", rate: 0.13 }]);
  });

  it("creates a usable row when none exists", async () => {
    await prisma.settings.delete({ where: { id: 1 } }).catch(() => {});
    const settings = await updateAdminSettings({ name: "Brand New Settings" });
    expect(settings.name).toBe("Brand New Settings");
    expect(settings.shipping.methods.length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 6: Run the test to verify it fails**

Run: `npx vitest run lib/dal/admin-settings.test.ts`
Expected: FAIL — `lib/dal/admin-settings.ts` does not exist yet.

- [ ] **Step 7: Implement the DAL**

Create `lib/dal/admin-settings.ts`:

```ts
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
```

- [ ] **Step 8: Run the test to verify it passes**

Run: `npx vitest run lib/dal/admin-settings.test.ts`
Expected: PASS, all 4 tests green. (This test suite mutates the shared singleton `Settings` row — `beforeAll`/`afterAll` snapshot and restore it, matching the care already taken in `lib/dal/auth.test.ts`'s create/delete-in-`beforeAll`/`afterAll` pattern.)

- [ ] **Step 9: Commit**

```bash
git add lib/validations/admin-settings.ts lib/validations/admin-settings.test.ts lib/dal/admin-settings.ts lib/dal/admin-settings.test.ts
git commit -m "feat: add admin settings DAL and validation schema"
```

---

## Task 2: API route

**Files:**
- Create: `app/api/admin/settings/route.ts`

- [ ] **Step 1: Create the route**

Create `app/api/admin/settings/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { getAdminSettings, updateAdminSettings } from "@/lib/dal/admin-settings";
import { settingsUpdateSchema } from "@/lib/validations/admin-settings";
import { logAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  const settings = await getAdminSettings();
  return NextResponse.json({ settings });
}

export async function PATCH(request: NextRequest) {
  let staff;
  try {
    staff = await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const body = await request.json().catch(() => null);
  const parsed = settingsUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings update" }, { status: 422 });
  }

  const settings = await updateAdminSettings(parsed.data);
  await logAudit({
    actor: staff.name,
    actorId: staff.id ?? "",
    role: staff.role,
    action: "settings.saved",
    target: "settings",
    targetId: "1",
  });
  return NextResponse.json({ settings });
}
```

(No route-handler test — see the plan header's "Test convention note.")

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add app/api/admin/settings/route.ts
git commit -m "feat: add staff-gated GET/PATCH settings route"
```

---

## Task 3: SettingsForm component

**Files:**
- Create: `components/admin/settings-form.tsx`

- [ ] **Step 1: Create the component**

Create `components/admin/settings-form.tsx`:

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { CloudinaryImageUpload } from "@/components/admin/cloudinary-image-upload";
import { showError, showSuccess } from "@/lib/toast";
import type { AdminSettingsView } from "@/lib/dal/admin-settings";

type CarouselSlide = { img: string; title: string; text: string };
type ZoneRow = { id: string; label: string; prefixes: string; cents: number };
type MethodRow = { id: string; label: string; days: string; multiplier: number };
type TaxRateRow = { code: string; label: string; rate: number };

function toZoneRows(settings: AdminSettingsView): ZoneRow[] {
  return settings.shipping.zones.map((zone) => ({ ...zone, prefixes: zone.prefixes.join(", ") }));
}

export function SettingsForm({
  settings,
  onSaved,
}: {
  settings: AdminSettingsView;
  onSaved: (settings: AdminSettingsView) => void;
}) {
  const [name, setName] = useState(settings.name);
  const [tag, setTag] = useState(settings.tag);
  const [hero, setHero] = useState(settings.hero);
  const [about, setAbout] = useState(settings.about);
  const [email, setEmail] = useState(settings.email);
  const [phone, setPhone] = useState(settings.phone);
  const [shopEmail, setShopEmail] = useState(settings.shopEmail);
  const [shopPhone, setShopPhone] = useState(settings.shopPhone);
  const [addr, setAddr] = useState(settings.addr);
  const [hours, setHours] = useState(settings.hours);
  const [whatsapp, setWhatsapp] = useState(settings.whatsapp);
  const [logo, setLogo] = useState(settings.logo);
  const [heroImg, setHeroImg] = useState(settings.heroImg);
  const [gaId, setGaId] = useState(settings.gaId);
  const [carousel, setCarousel] = useState<CarouselSlide[]>(settings.carousel);
  const [freeOver, setFreeOver] = useState(settings.shipping.freeOverCents / 100);
  const [perKg, setPerKg] = useState(settings.shipping.perKgCents / 100);
  const [maxWeightKg, setMaxWeightKg] = useState(settings.shipping.maxWeightKg);
  const [zones, setZones] = useState<ZoneRow[]>(toZoneRows(settings));
  const [methods, setMethods] = useState(settings.shipping.methods);
  const [onShippingTax, setOnShippingTax] = useState(settings.onShippingTax);
  const [taxRates, setTaxRates] = useState<TaxRateRow[]>(
    settings.taxRates.map((rate) => ({ ...rate, rate: rate.rate * 100 }))
  );
  const [cur, setCur] = useState(settings.cur);
  const [currencyCode, setCurrencyCode] = useState(settings.currencyCode);
  const [invoicePrefix, setInvoicePrefix] = useState(settings.invoicePrefix);
  const [invoiceRetentionYears, setInvoiceRetentionYears] = useState(settings.invoiceRetentionYears);
  const [legalName, setLegalName] = useState(settings.legalName);
  const [legalAddr, setLegalAddr] = useState(settings.legalAddr);
  const [gstNumber, setGstNumber] = useState(settings.gstNumber);
  const [bank, setBank] = useState(settings.bank);
  const [lowStockThreshold, setLowStockThreshold] = useState(settings.lowStockThreshold);
  const [isSaving, setIsSaving] = useState(false);

  function updateCarouselSlide(index: number, patch: Partial<CarouselSlide>) {
    setCarousel((current) => current.map((slide, i) => (i === index ? { ...slide, ...patch } : slide)));
  }

  function updateZone(index: number, patch: Partial<ZoneRow>) {
    setZones((current) => current.map((zone, i) => (i === index ? { ...zone, ...patch } : zone)));
  }

  function updateMethod(index: number, patch: Partial<MethodRow>) {
    setMethods((current) => current.map((method, i) => (i === index ? { ...method, ...patch } : method)));
  }

  function updateTaxRate(index: number, patch: Partial<TaxRateRow>) {
    setTaxRates((current) => current.map((rate, i) => (i === index ? { ...rate, ...patch } : rate)));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    for (const zone of zones) {
      const hasPrefix = zone.prefixes.split(",").map((p) => p.trim()).filter(Boolean).length > 0;
      if (!hasPrefix) {
        showError(`Zone "${zone.label || zone.id}" needs at least one postal prefix`);
        return;
      }
    }

    setIsSaving(true);
    const payload = {
      name,
      tag,
      hero,
      about,
      email,
      phone,
      shopEmail,
      shopPhone,
      addr,
      hours,
      whatsapp,
      logo,
      heroImg,
      gaId,
      carousel,
      freeOverCents: Math.round(freeOver * 100),
      perKgCents: Math.round(perKg * 100),
      maxWeightKg,
      zones: zones.map((zone) => ({
        id: zone.id,
        label: zone.label,
        prefixes: zone.prefixes.split(",").map((p) => p.trim()).filter(Boolean),
        cents: Math.round(zone.cents),
      })),
      methods,
      onShippingTax,
      taxRates: taxRates.map((rate) => ({ ...rate, rate: rate.rate / 100 })),
      cur,
      currencyCode,
      invoicePrefix,
      invoiceRetentionYears,
      legalName,
      legalAddr,
      gstNumber,
      bank,
      lowStockThreshold,
    };

    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      showError(data?.error ?? "Could not save settings");
      return;
    }
    showSuccess("Settings saved");
    onSaved(data.settings);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <section className="space-y-4 rounded-lg border border-jnl-line p-6">
        <h3 className="font-semibold">General</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            Site name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Tagline
            <input
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
        </div>
        <label className="block text-sm">
          Hero text
          <textarea
            value={hero}
            onChange={(e) => setHero(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          About
          <textarea
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            rows={4}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
      </section>

      <section className="space-y-4 rounded-lg border border-jnl-line p-6">
        <h3 className="font-semibold">Contact & hours</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            Email
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Phone
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Shop email
            <input
              value={shopEmail}
              onChange={(e) => setShopEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Shop phone
            <input
              value={shopPhone}
              onChange={(e) => setShopPhone(e.target.value)}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            WhatsApp
            <input
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Hours
            <input
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
        </div>
        <label className="block text-sm">
          Address
          <input
            value={addr}
            onChange={(e) => setAddr(e.target.value)}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
      </section>

      <section className="space-y-4 rounded-lg border border-jnl-line p-6">
        <h3 className="font-semibold">Branding</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            Logo
            <CloudinaryImageUpload value={logo} onUploaded={setLogo} />
          </label>
          <label className="block text-sm">
            Hero image
            <CloudinaryImageUpload value={heroImg} onUploaded={setHeroImg} />
          </label>
        </div>
        <label className="block text-sm">
          Google Analytics ID
          <input
            value={gaId}
            onChange={(e) => setGaId(e.target.value)}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
      </section>

      <section className="space-y-4 rounded-lg border border-jnl-line p-6">
        <h3 className="font-semibold">Shop carousel</h3>
        {carousel.map((slide, i) => (
          <div
            key={i}
            className="grid gap-2 rounded-md border border-jnl-line p-3 sm:grid-cols-[120px_1fr_1fr_auto]"
          >
            <CloudinaryImageUpload
              value={slide.img}
              onUploaded={(url) => updateCarouselSlide(i, { img: url })}
            />
            <input
              placeholder="Title"
              value={slide.title}
              onChange={(e) => updateCarouselSlide(i, { title: e.target.value })}
              className="rounded-md border border-jnl-line px-3 py-2 text-sm"
            />
            <input
              placeholder="Text"
              value={slide.text}
              onChange={(e) => updateCarouselSlide(i, { text: e.target.value })}
              className="rounded-md border border-jnl-line px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => setCarousel((current) => current.filter((_, idx) => idx !== i))}
              className="text-sm text-destructive"
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setCarousel((current) => [...current, { img: "", title: "", text: "" }])}
          className="text-sm font-medium text-jnl-accent"
        >
          + Add slide
        </button>
      </section>

      <section className="space-y-4 rounded-lg border border-jnl-line p-6">
        <h3 className="font-semibold">Shipping</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm">
            Free shipping over ($)
            <input
              type="number"
              min={0}
              step="0.01"
              value={freeOver}
              onChange={(e) => setFreeOver(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Per-kg rate ($)
            <input
              type="number"
              min={0}
              step="0.01"
              value={perKg}
              onChange={(e) => setPerKg(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Max weight (kg)
            <input
              type="number"
              min={0}
              step="0.1"
              value={maxWeightKg}
              onChange={(e) => setMaxWeightKg(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Zones</p>
          {zones.map((zone, i) => (
            <div
              key={i}
              className="grid gap-2 rounded-md border border-jnl-line p-3 sm:grid-cols-[1fr_1fr_1fr_100px_auto]"
            >
              <input
                placeholder="id"
                value={zone.id}
                onChange={(e) => updateZone(i, { id: e.target.value })}
                className="rounded-md border border-jnl-line px-3 py-2 text-sm"
              />
              <input
                placeholder="Label"
                value={zone.label}
                onChange={(e) => updateZone(i, { label: e.target.value })}
                className="rounded-md border border-jnl-line px-3 py-2 text-sm"
              />
              <input
                placeholder="Prefixes (comma-separated)"
                value={zone.prefixes}
                onChange={(e) => updateZone(i, { prefixes: e.target.value })}
                className="rounded-md border border-jnl-line px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                placeholder="$"
                value={zone.cents / 100}
                onChange={(e) => updateZone(i, { cents: Math.round(Number(e.target.value) * 100) })}
                className="rounded-md border border-jnl-line px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => setZones((current) => current.filter((_, idx) => idx !== i))}
                className="text-sm text-destructive"
              >
                Remove
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setZones((current) => [...current, { id: "", label: "", prefixes: "", cents: 0 }])}
            className="text-sm font-medium text-jnl-accent"
          >
            + Add zone
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Methods</p>
          {methods.map((method, i) => (
            <div
              key={i}
              className="grid gap-2 rounded-md border border-jnl-line p-3 sm:grid-cols-[1fr_1fr_1fr_100px_auto]"
            >
              <input
                placeholder="id"
                value={method.id}
                onChange={(e) => updateMethod(i, { id: e.target.value })}
                className="rounded-md border border-jnl-line px-3 py-2 text-sm"
              />
              <input
                placeholder="Label"
                value={method.label}
                onChange={(e) => updateMethod(i, { label: e.target.value })}
                className="rounded-md border border-jnl-line px-3 py-2 text-sm"
              />
              <input
                placeholder="Days (e.g. 3-5 business days)"
                value={method.days}
                onChange={(e) => updateMethod(i, { days: e.target.value })}
                className="rounded-md border border-jnl-line px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                step="0.1"
                placeholder="×"
                value={method.multiplier}
                onChange={(e) => updateMethod(i, { multiplier: Number(e.target.value) })}
                className="rounded-md border border-jnl-line px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => setMethods((current) => current.filter((_, idx) => idx !== i))}
                disabled={methods.length <= 1}
                className="text-sm text-destructive disabled:opacity-40"
              >
                Remove
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setMethods((current) => [...current, { id: "", label: "", days: "", multiplier: 1 }])}
            className="text-sm font-medium text-jnl-accent"
          >
            + Add method
          </button>
        </div>
      </section>

      <section className="space-y-4 rounded-lg border border-jnl-line p-6">
        <h3 className="font-semibold">Tax</h3>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={onShippingTax}
            onChange={(e) => setOnShippingTax(e.target.checked)}
          />
          Apply tax to shipping
        </label>
        <div className="space-y-2">
          {taxRates.map((rate, i) => (
            <div
              key={i}
              className="grid gap-2 rounded-md border border-jnl-line p-3 sm:grid-cols-[100px_1fr_100px_auto]"
            >
              <input
                placeholder="Code (ON)"
                value={rate.code}
                onChange={(e) => updateTaxRate(i, { code: e.target.value.toUpperCase() })}
                className="rounded-md border border-jnl-line px-3 py-2 text-sm"
              />
              <input
                placeholder="Label (HST)"
                value={rate.label}
                onChange={(e) => updateTaxRate(i, { label: e.target.value })}
                className="rounded-md border border-jnl-line px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                placeholder="%"
                value={rate.rate}
                onChange={(e) => updateTaxRate(i, { rate: Number(e.target.value) })}
                className="rounded-md border border-jnl-line px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => setTaxRates((current) => current.filter((_, idx) => idx !== i))}
                className="text-sm text-destructive"
              >
                Remove
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setTaxRates((current) => [...current, { code: "", label: "", rate: 0 }])}
            className="text-sm font-medium text-jnl-accent"
          >
            + Add tax rate
          </button>
        </div>
      </section>

      <section className="space-y-4 rounded-lg border border-jnl-line p-6">
        <h3 className="font-semibold">Invoicing</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            Currency symbol
            <input
              value={cur}
              onChange={(e) => setCur(e.target.value)}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Currency code
            <input
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value.toLowerCase())}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Invoice prefix
            <input
              value={invoicePrefix}
              onChange={(e) => setInvoicePrefix(e.target.value)}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Invoice retention (years)
            <input
              type="number"
              min={1}
              value={invoiceRetentionYears}
              onChange={(e) => setInvoiceRetentionYears(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            GST/HST number
            <input
              value={gstNumber}
              onChange={(e) => setGstNumber(e.target.value)}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Low stock threshold
            <input
              type="number"
              min={0}
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(Number(e.target.value))}
              className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
            />
          </label>
        </div>
        <label className="block text-sm">
          Legal name
          <input
            value={legalName}
            onChange={(e) => setLegalName(e.target.value)}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Legal address
          <input
            value={legalAddr}
            onChange={(e) => setLegalAddr(e.target.value)}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Bank details
          <textarea
            value={bank}
            onChange={(e) => setBank(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
      </section>

      <Button type="submit" disabled={isSaving}>
        {isSaving ? "Saving..." : "Save settings"}
      </Button>
    </form>
  );
}
```

This depends on `CloudinaryImageUpload` (Cloudinary plan, Task 6) and `showError`/`showSuccess` (auth/toast plan, Task 2) — both must already exist.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add components/admin/settings-form.tsx
git commit -m "feat: add sectioned SettingsForm component"
```

---

## Task 4: Settings page and admin nav tab

**Files:**
- Create: `app/admin/settings/page.tsx`
- Modify: `app/admin/layout.tsx`

- [ ] **Step 1: Create the page**

Create `app/admin/settings/page.tsx`:

```tsx
"use client";

import { useEffect, useState } from "react";
import { SettingsForm } from "@/components/admin/settings-form";
import type { AdminSettingsView } from "@/lib/dal/admin-settings";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AdminSettingsView | null>(null);

  async function load() {
    const res = await fetch("/api/admin/settings");
    const data = await res.json();
    setSettings(data.settings);
  }

  useEffect(() => {
    // Fetches the settings row from the server on mount -- there's nothing
    // to derive locally, this is synchronizing with an external system.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  if (!settings) {
    return <p className="text-sm text-jnl-muted">Loading settings...</p>;
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Settings</h2>
      <SettingsForm settings={settings} onSaved={setSettings} />
    </div>
  );
}
```

- [ ] **Step 2: Add the tab**

In `app/admin/layout.tsx`, change:

```tsx
const TABS = [
  { href: "/admin/sales", label: "Sales" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/invoices", label: "Invoices" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/quotes", label: "Quotes" },
];
```

to:

```tsx
const TABS = [
  { href: "/admin/sales", label: "Sales" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/invoices", label: "Invoices" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/quotes", label: "Quotes" },
  { href: "/admin/settings", label: "Settings" },
];
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add app/admin/settings/page.tsx app/admin/layout.tsx
git commit -m "feat: add the admin Settings page and nav tab"
```

---

## Task 5: Final verification

**Files:** none (verification only)

- [ ] **Step 1: Full type check**

Run: `npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 2: Lint**

Run: `npm run lint`
Expected: zero errors.

- [ ] **Step 3: Full test suite**

Run: `npm test`
Expected: all tests pass, including the new `lib/validations/admin-settings.test.ts` and `lib/dal/admin-settings.test.ts`.

- [ ] **Step 4: Manual verification**

Run: `npm run dev`, sign in as staff, go to `/admin/settings`. Confirm every section loads with the current DB values (cross-check a couple against the public site: the header's site name, `/about`'s copy, `/shop`'s carousel). Change the site name and save — confirm a "Settings saved" toast and that `/about` reflects the new name after a reload. Add a shipping zone with prefixes, save, then go through `/checkout` with a postal code matching that zone's prefix and confirm the zone's rate is quoted. Add a tax rate row and confirm it affects the checkout tax quote for that province. Try removing all prefixes from an existing zone and submitting — confirm the client-side guard blocks it with a toast before any request is sent.

- [ ] **Step 5: Commit (only if Step 4 surfaced fixes)**

If manual verification turned up any issue, fix it, then:

```bash
git add -A
git commit -m "fix: address issues found in admin settings manual verification"
```

If nothing needed fixing, there is nothing to commit for this task.
