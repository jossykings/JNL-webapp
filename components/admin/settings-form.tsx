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
  // settings.taxRates[].rate is already a whole percentage (5 means 5%,
  // matching lib/tax.ts's `taxableCents * (rate.rate / 100)`) -- no unit
  // conversion needed between the stored value and this percent input.
  const [taxRates, setTaxRates] = useState<TaxRateRow[]>(settings.taxRates);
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
      taxRates,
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