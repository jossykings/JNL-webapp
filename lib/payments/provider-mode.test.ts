import { describe, expect, it, afterEach, vi } from "vitest";
import { isSandboxMode } from "./provider-mode";

describe("isSandboxMode", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is sandbox when no secret key is configured", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    expect(isSandboxMode()).toBe(true);
  });

  it("is not sandbox for a test-mode key", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_abc123");
    vi.stubEnv("ALLOW_LIVE_PAYMENTS", "");
    expect(isSandboxMode()).toBe(false);
  });

  it("falls back to sandbox for a live key without the safety flag", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_abc123");
    vi.stubEnv("ALLOW_LIVE_PAYMENTS", "");
    expect(isSandboxMode()).toBe(true);
  });

  it("allows a live key once ALLOW_LIVE_PAYMENTS=true is set", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_abc123");
    vi.stubEnv("ALLOW_LIVE_PAYMENTS", "true");
    expect(isSandboxMode()).toBe(false);
  });

  it("treats any value other than the literal string 'true' as not allowed", () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_abc123");
    vi.stubEnv("ALLOW_LIVE_PAYMENTS", "1");
    expect(isSandboxMode()).toBe(true);
  });
});