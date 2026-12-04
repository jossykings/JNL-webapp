import { prisma } from "../prisma";

export const QUOTE_STATUSES = ["new", "contacted", "won", "closed"] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

export async function listAdminQuotes() {
  return prisma.quote.findMany({ orderBy: { createdAt: "desc" } });
}

export async function updateQuoteStatus(id: string, status: QuoteStatus) {
  const existing = await prisma.quote.findUnique({ where: { id } });
  if (!existing) return null;
  return prisma.quote.update({ where: { id }, data: { status } });
}