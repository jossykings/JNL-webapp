import { prisma } from "../prisma";

export type ActiveProduct = {
  id: string;
  sku: string;
  name: string;
  category: string;
  priceCents: number;
  icon: string;
  image: string;
  description: string;
  stock: number;
};

export async function getActiveProducts(): Promise<ActiveProduct[]> {
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { createdAt: "asc" },
  });
  return products.map((product) => ({
    id: product.id,
    sku: product.sku,
    name: product.name,
    category: product.category,
    priceCents: product.priceCents,
    icon: product.icon,
    image: product.image,
    description: product.description,
    stock: product.stock,
  }));
}