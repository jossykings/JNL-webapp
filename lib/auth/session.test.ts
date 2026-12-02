import { describe, expect, it } from "vitest";
import {
  signCustomerSession,
  verifyCustomerSession,
  signStaffSession,
  verifyStaffSession,
} from "./session";

describe("customer session", () => {
  it("round-trips sub and tv through sign/verify", async () => {
    const token = await signCustomerSession({ sub: "user_1", tv: 0 });
    const payload = await verifyCustomerSession(token);
    expect(payload).toEqual({ sub: "user_1", tv: 0 });
  });

  it("rejects a garbage token", async () => {
    expect(await verifyCustomerSession("not-a-real-token")).toBeNull();
  });
});

describe("staff session", () => {
  it("round-trips a named staff session", async () => {
    const token = await signStaffSession({ sub: "staff_1", tv: 2, role: "admin" });
    const payload = await verifyStaffSession(token);
    expect(payload).toEqual({ sub: "staff_1", tv: 2, role: "admin" });
  });

  it("round-trips a master-password super session with no sub", async () => {
    const token = await signStaffSession({ role: "super" });
    const payload = await verifyStaffSession(token);
    expect(payload).toEqual({ sub: undefined, tv: undefined, role: "super" });
  });

  it("rejects a garbage token", async () => {
    expect(await verifyStaffSession("not-a-real-token")).toBeNull();
  });
});