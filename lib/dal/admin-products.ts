import { prisma } from "../prisma";

export async function listAdminProducts() {
  return prisma.product.findMany({ orderBy: { createdAt: "asc" } });
}

export async function getAdminProduct(id: string) {
  return prisma.product.findUnique({ where: { id } });
}

export type AdminProductInput = {
  id?: string;
  sku?: string;
  name?: string;
  category?: string;
  priceCents?: number;
  icon?: string;
  description?: string;
  stock?: number;
  weightKg?: number;
  active?: boolean;
  image?: string;
};

// Only the fields actually present in `input` are written. This is the fix
// for legacy's data-loss bug: its full-record replace reset sku/weightKg/
// active to defaults on every edit because its edit form never submitted
// them. Here, omitting a field always means "leave it alone."
export async function upsertAdminProduct(input: AdminProductInput) {
  const data: Record<string, unknown> = {};
  if (input.sku !== undefined) data.sku = input.sku.toUpperCase();
  if (input.name !== undefined) data.name = input.name;
  if (input.category !== undefined) data.category = input.category || "General";
  if (input.priceCents !== undefined) data.priceCents = input.priceCents;
  if (input.icon !== undefined) data.icon = input.icon || "package";
  if (input.description !== undefined) data.description = input.description;
  if (input.stock !== undefined) data.stock = Math.max(0, Math.floor(input.stock));
  if (input.weightKg !== undefined) data.weightKg = Math.max(0, input.weightKg);
  if (input.active !== undefined) data.active = input.active;
  if (input.image !== undefined) data.image = input.image;

  if (input.id) {
    return prisma.product.update({ where: { id: input.id }, data });
  }

  return prisma.product.create({
    data: {
      sku: data.sku as string,
      name: (data.name as string) ?? "",
      category: (data.category as string) ?? "General",
      priceCents: (data.priceCents as number) ?? 0,
      icon: (data.icon as string) ?? "package",
      description: (data.description as string) ?? "",
      stock: (data.stock as number) ?? 0,
      weightKg: (data.weightKg as number) ?? 1,
      active: data.active === undefined ? true : (data.active as boolean),
      image: (data.image as string) ?? "",
    },
  });
}

export async function deleteAdminProduct(id: string): Promise<void> {
  await prisma.product.delete({ where: { id } });
}