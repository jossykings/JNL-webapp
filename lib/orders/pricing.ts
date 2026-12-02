import { prisma } from "../prisma";
import { shippingOptions, type ShippingConfig } from "../shipping";
import { taxFor, type TaxRates } from "../tax";

export type CartLineInput = { id: string; qty: number };

export type PricedLine = {
  id: string;
  name: string;
  sku: string;
  unitCents: number;
  qty: number;
  weightKg: number;
  category: string;
};

export async function priceLines(
  rawItems: CartLineInput[]
): Promise<{ lines: PricedLine[]; errors: string[] }> {
  const lines: PricedLine[] = [];
  const errors: string[] = [];
  if (rawItems.length === 0) return { lines, errors: ["Your cart is empty."] };

  const seen = new Set<string>();
  for (const item of rawItems.slice(0, 100)) {
    const id = String(item.id).slice(0, 40);
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const product = await prisma.product.findUnique({ where: { id } });
    if (!product || !product.active) {
      errors.push("An item in your cart is no longer available.");
      continue;
    }
    const qty = Math.floor(Number(item.qty));
    if (!Number.isFinite(qty) || qty < 1) {
      errors.push("Quantities must be at least 1.");
      continue;
    }
    if (qty > product.stock) {
      errors.push(`Only ${product.stock} × ${product.name} left in stock.`);
    }
    lines.push({
      id: product.id,
      name: product.name,
      sku: product.sku,
      unitCents: product.priceCents,
      qty: Math.min(qty, 999),
      weightKg: product.weightKg,
      category: product.category,
    });
  }
  return { lines, errors };
}

export type QuoteInput = {
  items: CartLineInput[];
  postalCode: string;
  province: string;
  method: string;
};

export type QuoteConfig = {
  shipping: ShippingConfig;
  taxRates: TaxRates;
  onShippingTax: boolean;
  currency: string;
};

export type QuoteResult = {
  ok: boolean;
  lines: PricedLine[];
  subtotalCents: number;
  weightKg: number;
  addressReady: boolean;
  serviceable: boolean;
  postalCode: string;
  province: string;
  zone: string;
  shippingMethods: { id: string; label: string; days: string; zone: string; cents: number }[];
  shippingMethod: string;
  shippingLabel: string;
  shippingCents: number;
  freeShipping: boolean;
  taxCents: number;
  taxLabel: string;
  taxRate: number;
  totalCents: number;
  currency: string;
  issues: string[];
  error: string;
};

export async function quote(input: QuoteInput, config: QuoteConfig): Promise<QuoteResult> {
  const { lines, errors } = await priceLines(input.items);
  const subtotalCents = lines.reduce((sum, line) => sum + line.unitCents * line.qty, 0);
  const weightKg = lines.reduce((sum, line) => sum + line.weightKg * line.qty, 0);
  const issues = [...errors];

  const base: QuoteResult = {
    ok: false,
    lines,
    subtotalCents,
    weightKg,
    addressReady: false,
    serviceable: false,
    postalCode: "",
    province: "",
    zone: "",
    shippingMethods: [],
    shippingMethod: "",
    shippingLabel: "",
    shippingCents: 0,
    freeShipping: false,
    taxCents: 0,
    taxLabel: "",
    taxRate: 0,
    totalCents: 0,
    currency: config.currency,
    issues,
    error: issues[0] ?? "",
  };

  if (lines.length === 0) return { ...base, error: issues[0] ?? "Your cart is empty." };

  const hasDestinationInput = input.postalCode.trim() !== "" || input.province.trim() !== "";
  if (!hasDestinationInput) return base;

  const shipResult = shippingOptions({
    subtotalCents,
    weightKg,
    postalCode: input.postalCode,
    province: input.province,
    config: config.shipping,
  });

  if (!shipResult.ok) {
    return { ...base, error: issues[0] || shipResult.error };
  }

  const chosen =
    shipResult.options.find((option) => option.id === input.method) ?? shipResult.options[0] ?? null;
  const shippingCents = chosen ? chosen.cents : 0;
  const taxableCents = Math.max(0, subtotalCents + (config.onShippingTax ? shippingCents : 0));
  const tax = taxFor({ province: shipResult.province, taxableCents, rates: config.taxRates });
  const totalCents = Math.max(0, subtotalCents + shippingCents + tax.cents);

  return {
    ...base,
    ok: issues.length === 0,
    addressReady: true,
    serviceable: shipResult.serviceable,
    postalCode: shipResult.postalCode,
    province: shipResult.province,
    zone: shipResult.zone,
    shippingMethods: shipResult.options,
    shippingMethod: chosen?.id ?? "",
    shippingLabel: chosen?.label ?? "",
    shippingCents,
    freeShipping: shipResult.free,
    taxCents: tax.cents,
    taxLabel: tax.label,
    taxRate: tax.rate,
    totalCents,
    error: issues[0] ?? "",
  };
}