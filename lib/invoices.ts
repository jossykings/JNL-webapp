import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { taxFor } from "./tax";

const STORAGE_DIR = process.env.INVOICE_STORAGE_DIR || path.join(process.cwd(), "storage", "invoices");

async function nextInvoiceNumber(tx: Prisma.TransactionClient): Promise<string> {
  const settings = await tx.settings.findUnique({ where: { id: 1 } });
  const prefix = settings?.invoicePrefix || "JNL";
  const year = new Date().getFullYear();
  const counter = await tx.counter.upsert({
    where: { key: "invoice" },
    create: { key: "invoice", value: 1 },
    update: { value: { increment: 1 } },
  });
  return `${prefix}-INV-${year}-${String(counter.value).padStart(4, "0")}`;
}

function renderInvoicePdf(invoice: {
  number: string;
  date: Date;
  customerName: string;
  customerEmail: string;
  items: { description: string; qty: number; unitCents: number }[];
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  taxLabel: string;
  totalCents: number;
  notes: string;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(20).text(`Invoice ${invoice.number}`, { align: "left" });
    doc.fontSize(10).text(invoice.date.toLocaleDateString("en-CA"));
    doc.moveDown();
    doc.fontSize(12).text(`Bill to: ${invoice.customerName}`);
    doc.fontSize(10).text(invoice.customerEmail);
    doc.moveDown();

    for (const item of invoice.items) {
      const lineTotal = ((item.unitCents * item.qty) / 100).toFixed(2);
      doc
        .fontSize(10)
        .text(`${item.description}  x${item.qty}  @ $${(item.unitCents / 100).toFixed(2)}  =  $${lineTotal}`);
    }
    doc.moveDown();
    doc.text(`Subtotal: $${(invoice.subtotalCents / 100).toFixed(2)}`);
    doc.text(`Shipping: $${(invoice.shippingCents / 100).toFixed(2)}`);
    doc.text(`${invoice.taxLabel || "Tax"}: $${(invoice.taxCents / 100).toFixed(2)}`);
    doc.fontSize(12).text(`Total: $${(invoice.totalCents / 100).toFixed(2)}`);
    if (invoice.notes) {
      doc.moveDown();
      doc.fontSize(10).text(invoice.notes);
    }
    doc.end();
  });
}

export type AdminInvoiceLineInput = { description: string; qty: number; unitCents: number };
export type CreateAdminInvoiceInput = {
  userId: string;
  items: AdminInvoiceLineInput[];
  taxProvince: string;
  shippingCents: number;
  paymentStatus: "unpaid" | "paid";
  notes: string;
  actor: string;
  issueDate?: string;
  dueDate?: string;
};

export async function createAdminInvoice(input: CreateAdminInvoiceInput) {
  const user = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!user) throw new Error("Select a registered customer");
  if (input.items.length === 0) throw new Error("Add at least one line item");
  if (input.items.length > 20) throw new Error("A maximum of 20 line items is allowed");

  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const taxRates = (settings?.tax as { rates?: Record<string, { rate: number; label: string }> } | null)?.rates ?? {};

  const subtotalCents = input.items.reduce((sum, item) => sum + item.unitCents * item.qty, 0);
  let taxCents = 0;
  let taxLabel = "";
  let taxRate = 0;
  if (input.taxProvince) {
    if (!taxRates[input.taxProvince]) throw new Error("Unknown tax province");
    const tax = taxFor({
      province: input.taxProvince,
      taxableCents: subtotalCents + input.shippingCents,
      rates: taxRates,
    });
    taxCents = tax.cents;
    taxLabel = tax.label;
    taxRate = tax.rate;
  }
  const totalCents = subtotalCents + input.shippingCents + taxCents;

  const invoice = await prisma.$transaction(async (tx) => {
    const number = await nextInvoiceNumber(tx);
    return tx.invoice.create({
      data: {
        number,
        type: "invoice",
        source: "admin",
        userId: user.id,
        date: input.issueDate ? new Date(input.issueDate) : new Date(),
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        subtotalCents,
        shippingCents: input.shippingCents,
        taxCents,
        taxLabel,
        taxRate,
        totalCents,
        paymentStatus: input.paymentStatus,
        notes: input.notes,
        createdBy: input.actor,
        snapshot: {
          customer: { name: user.name, email: user.email },
          items: input.items,
        },
        file: "",
      },
    });
  });

  const pdf = await renderInvoicePdf({
    number: invoice.number,
    date: invoice.date,
    customerName: user.name,
    customerEmail: user.email,
    items: input.items,
    subtotalCents,
    shippingCents: input.shippingCents,
    taxCents,
    taxLabel,
    totalCents,
    notes: input.notes,
  });

  mkdirSync(STORAGE_DIR, { recursive: true });
  const filename = `${invoice.id}.pdf`;
  writeFileSync(path.join(STORAGE_DIR, filename), pdf);

  return prisma.invoice.update({
    where: { id: invoice.id },
    data: { file: filename, bytes: pdf.length },
  });
}

export async function buildReceiptPdf(order: {
  number: string;
  customerName: string;
  customerEmail: string;
  totalCents: number;
  currency: string;
  paymentStatus: string;
  method: string;
  sandbox: boolean;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(20).text(`Receipt — Order ${order.number}`);
    if (order.sandbox) {
      doc.fontSize(10).fillColor("red").text("TEST / SANDBOX RECEIPT — no real payment was taken").fillColor("black");
    }
    doc.moveDown();
    doc.fontSize(12).text(`Customer: ${order.customerName}`);
    doc.fontSize(10).text(order.customerEmail);
    doc.moveDown();
    doc.fontSize(10).text("Method: Credit / debit card");
    doc.text(`Status: ${order.paymentStatus}`);
    doc.fontSize(12).text(`Amount: $${(order.totalCents / 100).toFixed(2)} ${order.currency.toUpperCase()}`);
    doc.end();
  });
}

export function receiptFilename(orderNumber: string): string {
  return `receipt-${orderNumber}`;
}