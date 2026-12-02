import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { isCustomerSessionValid, isStaffSessionValid } from "./auth";

describe("auth DAL session validation", () => {
  let userId: string;
  let staffId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Test User",
        email: `test-dal-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const staff = await prisma.staff.create({
      data: {
        name: "Test Staff",
        email: `test-dal-staff-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
        role: "admin",
      },
    });
    staffId = staff.id;
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: userId } });
    await prisma.staff.delete({ where: { id: staffId } });
  });

  it("validates a customer session whose tv matches the live record", async () => {
    const result = await isCustomerSessionValid({ sub: userId, tv: 0 });
    expect(result?.id).toBe(userId);
  });

  it("rejects a customer session with a stale tv", async () => {
    const result = await isCustomerSessionValid({ sub: userId, tv: 99 });
    expect(result).toBeNull();
  });

  it("rejects a customer session for a deleted user", async () => {
    const result = await isCustomerSessionValid({ sub: "nonexistent-id", tv: 0 });
    expect(result).toBeNull();
  });

  it("validates a named-staff session whose tv matches the live record", async () => {
    const result = await isStaffSessionValid({ sub: staffId, tv: 0, role: "admin" });
    expect(result?.id).toBe(staffId);
  });

  it("validates a master-password session with no sub, no live check", async () => {
    const result = await isStaffSessionValid({ role: "super" });
    expect(result).toEqual({ id: null, name: "Super admin", role: "super" });
  });

  it("rejects a staff session with a stale tv", async () => {
    const result = await isStaffSessionValid({ sub: staffId, tv: 5, role: "admin" });
    expect(result).toBeNull();
  });
});