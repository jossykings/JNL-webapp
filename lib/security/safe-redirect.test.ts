import { describe, expect, it } from "vitest";
import { safeCallbackUrl } from "./safe-redirect";

describe("safeCallbackUrl", () => {
  it("allows a same-origin relative path", () => {
    expect(safeCallbackUrl("/checkout")).toBe("/checkout");
  });

  it("falls back for an absolute external URL", () => {
    expect(safeCallbackUrl("https://evil.com")).toBe("/account");
  });

  it("falls back for a protocol-relative URL", () => {
    expect(safeCallbackUrl("//evil.com")).toBe("/account");
  });

  it("falls back for a backslash-prefixed path browsers treat as protocol-relative", () => {
    expect(safeCallbackUrl("/\\evil.com")).toBe("/account");
  });

  it("falls back for a tab-obfuscated protocol-relative URL", () => {
    // The URL parser strips ASCII tabs/newlines during normalization, so
    // this becomes "//evil.com" even though the raw string doesn't start
    // with "//" -- a naive string-prefix check would miss this.
    expect(safeCallbackUrl("/\t/evil.com")).toBe("/account");
  });

  it("falls back for a newline-obfuscated protocol-relative URL", () => {
    expect(safeCallbackUrl("/\n/evil.com")).toBe("/account");
  });

  it("preserves query string and hash on an allowed relative path", () => {
    expect(safeCallbackUrl("/checkout?step=2#summary")).toBe("/checkout?step=2#summary");
  });

  it("falls back for a non-leading-slash value", () => {
    expect(safeCallbackUrl("evil.com")).toBe("/account");
  });

  it("falls back for undefined/null", () => {
    expect(safeCallbackUrl(undefined)).toBe("/account");
    expect(safeCallbackUrl(null)).toBe("/account");
  });

  it("honors a custom fallback", () => {
    expect(safeCallbackUrl("javascript:alert(1)", "/login")).toBe("/login");
  });
});
