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
  // Stored and consumed as a whole percentage (5 means 5%), matching
  // lib/tax.ts's `taxableCents * (rate.rate / 100)` -- not a 0-1 fraction.
  rate: z.coerce.number().min(0).max(100),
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