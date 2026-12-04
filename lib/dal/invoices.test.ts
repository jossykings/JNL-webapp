import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { getInvoicesForUser } from "./invoices";

describe("invoices DAL", () => {
  let ownerId: string;
  let otherId: string;
  let invoiceId: string;

  beforeAll(async () => {
    const owner = await prisma.user.create({
      data: {
        name: "Invoices DAL Owner",
        email: `invoices-dal-owner-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    ownerId = owner.id;

    const other = await prisma.user.create({
      data: {
        name: "Invoices DAL Other",
        email: `invoices-dal-other-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    otherId = other.id;

    const invoice = await prisma.invoice.create({
      data: {
        number: `JNL-INV-TEST-${Date.now()}`,
        type: "invoice",
        source: "order",
        userId: ownerId,
        orderNumber: "JNL-2026-TEST",
        subtotalCents: 5000,
        totalCents: 5650,
        snapshot: {},
        file: "test-invoice.pdf",
      },
    });
    invoiceId = invoice.id;
  });

  afterAll(async () => {
    await prisma.invoice.delete({ where: { id: invoiceId } });
    await prisma.user.deleteMany({ where: { id: { in: [ownerId, otherId] } } });
  });

  it("lists only the owner's invoices", async () => {
    const invoices = await getInvoicesForUser(ownerId);
    expect(invoices.map((i) => i.id)).toContain(invoiceId);
  });

  it("returns no invoices for a different user", async () => {
    const invoices = await getInvoicesForUser(otherId);
    expect(invoices.map((i) => i.id)).not.toContain(invoiceId);
  });
});