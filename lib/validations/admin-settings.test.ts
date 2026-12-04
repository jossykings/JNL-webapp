import { describe, expect, it } from "vitest";
import { settingsUpdateSchema } from "./admin-settings";

describe("settingsUpdateSchema", () => {
  it("rejects a tax rate row missing a code", () => {
    const result = settingsUpdateSchema.safeParse({
      taxRates: [{ code: "", label: "HST", rate: 13 }],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a shipping zone with an empty prefixes list", () => {
    const result = settingsUpdateSchema.safeParse({
      zones: [{ id: "on", label: "Ontario", prefixes: [], cents: 1500 }],
    });
    expect(result.success).toBe(false);
  });

  it("accepts a well-formed partial update", () => {
    const result = settingsUpdateSchema.safeParse({
      name: "New Name",
      zones: [{ id: "on", label: "Ontario", prefixes: ["M", "L"], cents: 1500 }],
    });
    expect(result.success).toBe(true);
  });
});