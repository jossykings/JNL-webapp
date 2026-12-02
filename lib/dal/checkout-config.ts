import { prisma } from "../prisma";
import type { ShippingConfig } from "../shipping";
import type { TaxRates } from "../tax";

export type CheckoutConfig = {
  shipping: ShippingConfig;
  taxRates: TaxRates;
  onShippingTax: boolean;
  currency: string;
  invoicePrefix: string;
};

const DEFAULT_SHIPPING: ShippingConfig = {
  freeOverCents: 50000,
  perKgCents: 0,
  maxWeightKg: 500,
  zones: [],
  methods: [{ id: "standard", label: "Standard shipping", days: "3-5 business days", multiplier: 1 }],
};

export async function getCheckoutConfig(): Promise<CheckoutConfig> {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const shipping = (settings?.shipping as unknown as ShippingConfig) ?? DEFAULT_SHIPPING;
  const tax = (settings?.tax as { onShipping?: boolean; rates?: TaxRates } | null) ?? {};
  return {
    shipping,
    taxRates: tax.rates ?? {},
    onShippingTax: tax.onShipping !== false,
    currency: (settings?.currencyCode ?? "cad").toLowerCase(),
    invoicePrefix: settings?.invoicePrefix || "JNL",
  };
}