import { prisma } from "../prisma";

export type CartLine = { id: string; qty: number };

const MAX_RAW_ITEMS = 100;
const MAX_QTY = 99;

async function cleanCartItems(rawItems: { id: string; qty: number }[]): Promise<CartLine[]> {
  const seen = new Set<string>();
  const candidates: CartLine[] = [];

  for (const item of rawItems.slice(0, MAX_RAW_ITEMS)) {
    const id = String(item.id).slice(0, 40);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const qty = Number.isFinite(item.qty) ? Math.floor(item.qty) : 1;
    candidates.push({ id, qty: Math.min(MAX_QTY, Math.max(1, qty)) });
  }

  if (candidates.length === 0) return [];

  const activeProducts = await prisma.product.findMany({
    where: { id: { in: candidates.map((c) => c.id) }, active: true },
    select: { id: true },
  });
  const activeIds = new Set(activeProducts.map((p) => p.id));

  return candidates.filter((c) => activeIds.has(c.id));
}

export async function getCartForUser(userId: string): Promise<CartLine[]> {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: { items: true },
  });
  if (!cart) return [];
  return cart.items.map((item) => ({ id: item.productId, qty: item.qty }));
}

export async function replaceCartForUser(
  userId: string,
  rawItems: { id: string; qty: number }[]
): Promise<CartLine[]> {
  const items = await cleanCartItems(rawItems);

  await prisma.cart.upsert({
    where: { userId },
    create: {
      userId,
      items: { create: items.map((item) => ({ productId: item.id, qty: item.qty })) },
    },
    update: {
      items: {
        deleteMany: {},
        create: items.map((item) => ({ productId: item.id, qty: item.qty })),
      },
    },
  });

  return items;
}

export async function mergeCartForUser(
  userId: string,
  incomingRawItems: { id: string; qty: number }[]
): Promise<CartLine[]> {
  const existing = await getCartForUser(userId);
  const incoming = await cleanCartItems(incomingRawItems);

  const merged = new Map(existing.map((item) => [item.id, item.qty]));
  for (const item of incoming) {
    merged.set(item.id, Math.min(MAX_QTY, (merged.get(item.id) ?? 0) + item.qty));
  }

  const mergedItems = [...merged.entries()].map(([id, qty]) => ({ id, qty }));
  return replaceCartForUser(userId, mergedItems);
}

export async function clearCartForUser(userId: string): Promise<void> {
  await replaceCartForUser(userId, []);
}