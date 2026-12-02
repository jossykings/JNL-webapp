import { describe, expect, it } from "vitest";
import { taxFor } from "./tax";

describe("taxFor", () => {
  const rates = {
    ON: { label: "HST", rate: 13 },
    QC: { label: "GST + QST", rate: 14.975 },
  };

  it("computes tax for a configured province", () => {
    const result = taxFor({ province: "on", taxableCents: 10000, rates });
    expect(result).toEqual({ cents: 1300, label: "HST", rate: 13 });
  });

  it("rounds to the nearest cent", () => {
    const result = taxFor({ province: "QC", taxableCents: 10000, rates });
    expect(result.cents).toBe(1498); // 10000 * 0.14975 = 1497.5, rounds to 1498
  });

  it("returns zero tax for an unconfigured province", () => {
    const result = taxFor({ province: "BC", taxableCents: 10000, rates });
    expect(result).toEqual({ cents: 0, label: "", rate: 0 });
  });
});