import { describe, expect, it, afterEach } from "vitest";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { prisma } from "./prisma";
import { hashPassword } from "./auth/password";
import { createAdminInvoice } from "./invoices";

const STORAGE_DIR = process.env.INVOICE_STORAGE_DIR || path.join(process.cwd(), "storage", "invoices");

describe("createAdminInvoice", () => {
  let userId: string;
  let invoiceId: string | null = null;

  afterEach(async () => {
    if (invoiceId) {
      const filePath = path.join(STORAGE_DIR, `${invoiceId}.pdf`);
      if (existsSync(filePath)) rmSync(filePath);
      await prisma.invoice.deleteMany({ where: { id: invoiceId } });
      invoiceId = null;
    }
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  });

  it("creates an invoice with a computed total and a PDF file on disk", async () => {
    const user = await prisma.user.create({
      data: {
        name: "Invoice Test Customer",
        email: `admin-invoice-test-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const invoice = await createAdminInvoice({
      userId: user.id,
      items: [
        { description: "Consulting hours", qty: 2, unitCents: 10000 },
        { description: "Materials", qty: 1, unitCents: 5000 },
      ],
      taxProvince: "ON",
      shippingCents: 0,
      paymentStatus: "unpaid",
      notes: "",
      actor: "admin",
    });
    invoiceId = invoice.id;

    expect(invoice.subtotalCents).toBe(25000);
    expect(invoice.taxCents).toBe(Math.round(25000 * 0.13));
    expect(invoice.totalCents).toBe(25000 + Math.round(25000 * 0.13));
    expect(invoice.number).toMatch(/^JNL-INV-\d{4}-\d{4}$/);

    const filePath = path.join(STORAGE_DIR, invoice.file);
    expect(existsSync(filePath)).toBe(true);
  });

  it("rejects an unknown tax province", async () => {
    const user = await prisma.user.create({
      data: {
        name: "Invoice Test Customer 2",
        email: `admin-invoice-test-2-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    await expect(
      createAdminInvoice({
        userId: user.id,
        items: [{ description: "Item", qty: 1, unitCents: 1000 }],
        taxProvince: "ZZ",
        shippingCents: 0,
        paymentStatus: "unpaid",
        notes: "",
        actor: "admin",
      })
    ).rejects.toThrow();
  });
});