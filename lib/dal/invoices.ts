import { prisma } from "../prisma";
import type { InvoiceType } from "@prisma/client";

export type InvoiceSummary = {
  id: string;
  number: string;
  type: InvoiceType;
  date: Date;
  orderNumber: string;
  totalCents: number;
  currency: string;
  paymentStatus: string;
};

export async function getInvoicesForUser(userId: string): Promise<InvoiceSummary[]> {
  const invoices = await prisma.invoice.findMany({
    where: { userId },
    orderBy: { date: "desc" },
  });
  return invoices.map((invoice) => ({
    id: invoice.id,
    number: invoice.number,
    type: invoice.type,
    date: invoice.date,
    orderNumber: invoice.orderNumber,
    totalCents: invoice.totalCents,
    currency: invoice.currency,
    paymentStatus: invoice.paymentStatus,
  }));
}