import { describe, expect, it, afterEach } from "vitest";
import { prisma } from "../prisma";
import { listAdminQuotes, updateQuoteStatus, QUOTE_STATUSES } from "./admin-quotes";

describe("admin quotes DAL", () => {
  let createdId: string | null = null;

  afterEach(async () => {
    if (createdId) {
      await prisma.quote.deleteMany({ where: { id: createdId } });
      createdId = null;
    }
  });

  it("lists quotes newest first", async () => {
    const quote = await prisma.quote.create({
      data: { name: "Quote DAL Test", details: "Need a quote" },
    });
    createdId = quote.id;
    const quotes = await listAdminQuotes();
    expect(quotes[0].id).toBe(quote.id);
  });

  it("exposes the exact 4-value status enum", () => {
    expect(QUOTE_STATUSES).toEqual(["new", "contacted", "won", "closed"]);
  });

  it("updates a quote's status -- the fix for a route that never existed", async () => {
    const quote = await prisma.quote.create({
      data: { name: "Quote Status Test", details: "Need a quote", status: "new" },
    });
    createdId = quote.id;

    const updated = await updateQuoteStatus(quote.id, "contacted");
    expect(updated?.status).toBe("contacted");

    const fresh = await prisma.quote.findUnique({ where: { id: quote.id } });
    expect(fresh?.status).toBe("contacted");
  });

  it("returns null for an unknown quote id", async () => {
    const updated = await updateQuoteStatus("does-not-exist", "won");
    expect(updated).toBeNull();
  });
});