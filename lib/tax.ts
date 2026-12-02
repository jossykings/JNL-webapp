export type TaxRate = { label: string; rate: number };
export type TaxRates = Record<string, TaxRate>;
export type TaxResult = { cents: number; label: string; rate: number };

export function taxFor({
  province,
  taxableCents,
  rates,
}: {
  province: string;
  taxableCents: number;
  rates: TaxRates;
}): TaxResult {
  const rate = rates[province.toUpperCase()];
  if (!rate || !rate.rate) return { cents: 0, label: "", rate: 0 };
  const cents = Math.round(taxableCents * (rate.rate / 100));
  return { cents, label: rate.label, rate: rate.rate };
}