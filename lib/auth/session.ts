import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

// Uses the Web Crypto API (global `crypto`), not `node:crypto` -- this
// module is imported by middleware.ts, which runs in the Edge Runtime,
// where `node:crypto` isn't supported.
function generateFallbackSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const fallbackSecret = generateFallbackSecret();
const SECRET = process.env.SECRET || fallbackSecret;
const secretKey = new TextEncoder().encode(SECRET);

export type CustomerSessionPayload = { sub: string; tv: number };
export type StaffSessionPayload = {
  sub?: string;
  tv?: number;
  role: "admin" | "super";
};

const CUSTOMER_COOKIE = "jnl_session";
const STAFF_COOKIE = "jnl_staff_session";

export async function signCustomerSession(
  payload: CustomerSessionPayload
): Promise<string> {
  return new SignJWT({ sub: payload.sub, tv: payload.tv })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("30d")
    .sign(secretKey);
}

export async function verifyCustomerSession(
  token: string
): Promise<CustomerSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey);
    if (typeof payload.sub !== "string" || typeof payload.tv !== "number") {
      return null;
    }
    return { sub: payload.sub, tv: payload.tv };
  } catch {
    return null;
  }
}

export async function signStaffSession(
  payload: StaffSessionPayload
): Promise<string> {
  return new SignJWT({ sub: payload.sub, tv: payload.tv, role: payload.role })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("24h")
    .sign(secretKey);
}

export async function verifyStaffSession(
  token: string
): Promise<StaffSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey);
    if (payload.role !== "admin" && payload.role !== "super") return null;
    return {
      sub: typeof payload.sub === "string" ? payload.sub : undefined,
      tv: typeof payload.tv === "number" ? payload.tv : undefined,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

export async function setCustomerSessionCookie(token: string) {
  const store = await cookies();
  store.set(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearCustomerSessionCookie() {
  const store = await cookies();
  store.delete(CUSTOMER_COOKIE);
}

export async function getCustomerSessionCookie(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(CUSTOMER_COOKIE)?.value;
}

export async function setStaffSessionCookie(token: string) {
  const store = await cookies();
  store.set(STAFF_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24,
  });
}

export async function clearStaffSessionCookie() {
  const store = await cookies();
  store.delete(STAFF_COOKIE);
}

export async function getStaffSessionCookie(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(STAFF_COOKIE)?.value;
}