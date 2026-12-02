import { cache } from "react";
import { prisma } from "../prisma";
import type { CustomerSessionPayload, StaffSessionPayload } from "../auth/session";
import {
  getCustomerSessionCookie,
  getStaffSessionCookie,
  verifyCustomerSession,
  verifyStaffSession,
} from "../auth/session";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
};

export type CurrentStaff = {
  id: string | null;
  name: string;
  role: "admin" | "super";
};

export class AuthError extends Error {
  constructor(public kind: "customer" | "staff") {
    super("Unauthorized");
  }
}

export async function isCustomerSessionValid(
  payload: CustomerSessionPayload
): Promise<CurrentUser | null> {
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user) return null;
  if (user.tokenVersion !== payload.tv) return null;
  return { id: user.id, name: user.name, email: user.email, phone: user.phone };
}

export async function isStaffSessionValid(
  payload: StaffSessionPayload
): Promise<CurrentStaff | null> {
  if (!payload.sub) {
    return { id: null, name: "Super admin", role: "super" };
  }
  const staff = await prisma.staff.findUnique({ where: { id: payload.sub } });
  if (!staff) return null;
  if (staff.tokenVersion !== payload.tv) return null;
  return { id: staff.id, name: staff.name, role: staff.role };
}

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = await getCustomerSessionCookie();
  if (!token) return null;
  const payload = await verifyCustomerSession(token);
  if (!payload) return null;
  return isCustomerSessionValid(payload);
})

export async function requireCustomer(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("customer");
  return user;
}

export const getCurrentStaff = cache(async (): Promise<CurrentStaff | null> => {
  const token = await getStaffSessionCookie();
  if (!token) return null;
  const payload = await verifyStaffSession(token);
  if (!payload) return null;
  return isStaffSessionValid(payload);
})

export async function requireStaff(role: "admin" | "super"): Promise<CurrentStaff> {
  const staff = await getCurrentStaff();
  if (!staff) throw new AuthError("staff");
  if (role === "super" && staff.role !== "super") throw new AuthError("staff");
  return staff;
}