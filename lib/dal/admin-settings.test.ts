import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";
import { getAdminSettings, updateAdminSettings } from "./admin-settings";

describe("admin settings DAL", () => {
  let original: Awaited<ReturnType<typeof prisma.settings.findUnique>>;

  beforeAll(async () => {
    original = await prisma.settings.findUnique({ where: { id: 1 } });
  });

  afterAll(async () => {
    if (original) {
      // `original`'s Json columns read back as `JsonValue` (which admits
      // `null`), but Prisma's write-side input types require `InputJsonValue`
      // -- a real row's tax/shipping/carousel are never actually null (the
      // columns aren't nullable), so this cast is safe for restoring a row
      // we just read.
      await prisma.settings.upsert({
        where: { id: 1 },
        create: original as Prisma.SettingsCreateInput,
        update: original as Prisma.SettingsUpdateInput,
      });
    }
  });

  it("only writes the fields present in a partial update", async () => {
    const before = await getAdminSettings();
    await updateAdminSettings({ name: "Updated Test Name" });
    const after = await getAdminSettings();
    expect(after.name).toBe("Updated Test Name");
    expect(after.email).toBe(before.email);
    expect(after.legalName).toBe(before.legalName);
  });

  it("merges a partial shipping update onto the existing shipping blob rather than replacing it", async () => {
    const before = await getAdminSettings();
    await updateAdminSettings({ freeOverCents: 12345 });
    const after = await getAdminSettings();
    expect(after.shipping.freeOverCents).toBe(12345);
    expect(after.shipping.methods).toEqual(before.shipping.methods);
    expect(after.shipping.zones).toEqual(before.shipping.zones);
  });

  it("merges a partial tax update onto the existing tax blob rather than replacing it", async () => {
    // rate is a whole percentage (13 means 13%), matching lib/tax.ts's
    // `taxableCents * (rate.rate / 100)` -- not a 0-1 fraction.
    await updateAdminSettings({ taxRates: [{ code: "ON", label: "HST", rate: 13 }] });
    const after = await getAdminSettings();
    expect(after.taxRates).toEqual([{ code: "ON", label: "HST", rate: 13 }]);

    await updateAdminSettings({ onShippingTax: false });
    const afterTwo = await getAdminSettings();
    expect(afterTwo.onShippingTax).toBe(false);
    expect(afterTwo.taxRates).toEqual([{ code: "ON", label: "HST", rate: 13 }]);
  });

  it("creates a usable row when none exists", async () => {
    await prisma.settings.delete({ where: { id: 1 } }).catch(() => {});
    const settings = await updateAdminSettings({ name: "Brand New Settings" });
    expect(settings.name).toBe("Brand New Settings");
    expect(settings.shipping.methods.length).toBeGreaterThan(0);
  });
});