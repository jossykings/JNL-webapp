export const PROVINCES: [string, string][] = [
  ["AB", "Alberta"],
  ["BC", "British Columbia"],
  ["MB", "Manitoba"],
  ["NB", "New Brunswick"],
  ["NL", "Newfoundland and Labrador"],
  ["NS", "Nova Scotia"],
  ["NT", "Northwest Territories"],
  ["NU", "Nunavut"],
  ["ON", "Ontario"],
  ["PE", "Prince Edward Island"],
  ["QC", "Quebec"],
  ["SK", "Saskatchewan"],
  ["YT", "Yukon"],
];
export const PROVINCE_CODES = PROVINCES.map(([code]) => code);

const LETTER_PROVINCE: Record<string, string> = {
  A: "NL", B: "NS", C: "PE", E: "NB", G: "QC", H: "QC", J: "QC",
  K: "ON", L: "ON", M: "ON", N: "ON", P: "ON",
  R: "MB", S: "SK", T: "AB", V: "BC", X: "NT", Y: "YT",
};

const POSTAL_RE = /^[ABCEGHJKLMNPRSTVXY]\d[ABCEGHJKLMNPRSTVWXYZ] ?\d[ABCEGHJKLMNPRSTVWXYZ]\d$/;

export function normalizePostal(raw: string): string {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s.length === 6 ? `${s.slice(0, 3)} ${s.slice(3)}` : s;
}

export function validPostal(raw: string): boolean {
  return POSTAL_RE.test(normalizePostal(raw));
}

export type DestinationResult =
  | { ok: true; postalCode: string; province: string }
  | { ok: false; reason: string; province?: string };

export function checkDestination({
  postalCode,
  province,
}: {
  postalCode: string;
  province: string;
}): DestinationResult {
  const pc = normalizePostal(postalCode);
  if (!pc) return { ok: false, reason: "Enter your Canadian postal code to calculate delivery." };
  if (!validPostal(pc)) {
    return {
      ok: false,
      reason: "That postal code is not a valid Canadian postal code (e.g. M5V 3L9).",
    };
  }
  const expected = LETTER_PROVINCE[pc[0]];
  const prov = province.toUpperCase();
  if (!PROVINCE_CODES.includes(prov)) {
    return { ok: false, reason: "Choose your province or territory.", province: expected };
  }
  if (prov !== expected) {
    return {
      ok: false,
      reason: `Postal code ${pc} belongs to ${expected}, not ${prov}.`,
      province: expected,
    };
  }
  return { ok: true, postalCode: pc, province: prov };
}

export type ShippingZone = { id: string; label: string; prefixes: string[]; cents: number };
export type ShippingMethod = { id: string; label: string; days: string; multiplier: number };
export type ShippingConfig = {
  freeOverCents: number;
  perKgCents: number;
  maxWeightKg: number;
  zones: ShippingZone[];
  methods: ShippingMethod[];
};

function zoneFor(
  postalCode: string,
  zones: ShippingZone[]
): { zone: ShippingZone; prefix: string } | null {
  const pc = normalizePostal(postalCode).replace(" ", "");
  let best: { zone: ShippingZone; prefix: string } | null = null;
  for (const zone of zones) {
    for (const raw of zone.prefixes) {
      const prefix = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (prefix && pc.startsWith(prefix) && (!best || prefix.length > best.prefix.length)) {
        best = { zone, prefix };
      }
    }
  }
  return best;
}

export type ShippingOption = { id: string; label: string; days: string; zone: string; cents: number };
export type ShippingOptionsResult =
  | {
      ok: true;
      serviceable: true;
      postalCode: string;
      province: string;
      zone: string;
      free: boolean;
      options: ShippingOption[];
    }
  | { ok: false; serviceable?: false; error: string; options: never[] };

export function shippingOptions({
  subtotalCents,
  weightKg,
  postalCode,
  province,
  config,
}: {
  subtotalCents: number;
  weightKg: number;
  postalCode: string;
  province: string;
  config: ShippingConfig;
}): ShippingOptionsResult {
  const dest = checkDestination({ postalCode, province });
  if (!dest.ok) return { ok: false, error: dest.reason, options: [] };

  const match = zoneFor(dest.postalCode, config.zones);
  if (!match) {
    return {
      ok: false,
      serviceable: false,
      error: `Sorry — we do not deliver to ${dest.postalCode} yet.`,
      options: [],
    };
  }

  const weight = Math.max(0, weightKg);
  if (weight > config.maxWeightKg) {
    return {
      ok: false,
      error: `Orders over ${config.maxWeightKg} kg need a custom freight quote — please contact us.`,
      options: [],
    };
  }

  const free = config.freeOverCents > 0 && subtotalCents >= config.freeOverCents;
  const extraKg = Math.max(0, Math.ceil(weight - 1));
  const base = match.zone.cents + extraKg * config.perKgCents;

  const options: ShippingOption[] = config.methods.map((method) => ({
    id: method.id,
    label: method.label,
    days: method.days,
    zone: match.zone.label,
    cents: free ? 0 : Math.round(base * method.multiplier),
  }));

  return {
    ok: true,
    serviceable: true,
    postalCode: dest.postalCode,
    province: dest.province,
    zone: match.zone.label,
    free,
    options,
  };
}