import { z } from "zod";

export const PRODUCT_ICONS = [
  "package",
  "wrench",
  "hard-hat",
  "plug",
  "box",
  "bolt",
  "shield",
  "cog",
  "building",
  "ruler",
  "screw",
  "processor",
] as const;

export const productUpsertSchema = z.object({
  sku: z.string().trim().max(40).optional(),
  name: z.string().trim().min(1).max(150).optional(),
  category: z.string().trim().max(60).optional(),
  priceCents: z.coerce.number().int().min(0).optional(),
  icon: z.enum(PRODUCT_ICONS).optional(),
  description: z.string().trim().max(500).optional(),
  stock: z.coerce.number().int().min(0).optional(),
  weightKg: z.coerce.number().min(0).optional(),
  active: z.boolean().optional(),
  image: z.string().max(2_000_000).optional(),
});