import { describe, expect, it } from "vitest";
import { rateLimit } from "./rate-limit";

describe("rateLimit", () => {
  it("allows requests up to the max, then blocks", () => {
    const opts = { name: "test-bucket-1", ip: "1.1.1.1", windowMs: 60_000, max: 3 };
    expect(rateLimit(opts).ok).toBe(true);
    expect(rateLimit(opts).ok).toBe(true);
    expect(rateLimit(opts).ok).toBe(true);
    expect(rateLimit(opts).ok).toBe(false);
  });

  it("tracks separate buckets per name even for the same IP", () => {
    const ip = "2.2.2.2";
    expect(rateLimit({ name: "bucket-a", ip, windowMs: 60_000, max: 1 }).ok).toBe(true);
    expect(rateLimit({ name: "bucket-b", ip, windowMs: 60_000, max: 1 }).ok).toBe(true);
  });

  it("tracks separate buckets per IP even for the same name", () => {
    expect(rateLimit({ name: "bucket-c", ip: "3.3.3.3", windowMs: 60_000, max: 1 }).ok).toBe(true);
    expect(rateLimit({ name: "bucket-c", ip: "4.4.4.4", windowMs: 60_000, max: 1 }).ok).toBe(true);
  });
});