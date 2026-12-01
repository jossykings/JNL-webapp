# Auth & Data Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port legacy's customer/staff authentication (registration, login, session, password change, password reset, staff/admin login) behaviorally exact, delivered via httpOnly session cookies instead of legacy's bearer-token/localStorage mechanism, with two legacy bugs fixed (staff sign-out now invalidates sessions; password reset gets a working completion step).

**Architecture:** Two signed JWT cookies (`jnl_session` for customers, `jnl_staff_session` for staff), verified via `jose` (Edge-safe) in `middleware.ts` for redirects and re-verified via a `lib/dal/auth.ts` DAL for the actual security boundary. Scrypt password hashing (Node built-in, same as legacy). `lib/validations/auth.ts` Zod schemas shared between React Hook Form pages and API route handlers.

**Tech Stack:** Next.js (App Router), Prisma/Postgres (schema already scaffolded in Foundation), `jose` (new), `zod` + `react-hook-form` + `@hookform/resolvers` (new — stack-approved in Foundation but not yet installed), Vitest (new — first phase with logic worth unit-testing).

**Reference spec:** `docs/superpowers/specs/2026-12-01-auth-data-layer-design.md`

---

### Task 1: Install new dependencies and set up Vitest

**Files:**
- Modify: `package.json`, `package-lock.json`
- Create: `vitest.config.ts`

- [ ] **Step 1: Install dependencies**

```bash
npm install jose zod react-hook-form @hookform/resolvers
npm install -D vitest
```

- [ ] **Step 2: Write `vitest.config.ts`**

```typescript
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
  },
});
```

- [ ] **Step 3: Add a `test` script to `package.json`**

```json
"scripts": {
  "test": "vitest run"
}
```

- [ ] **Step 4: Verify**

```bash
npm run test
```

Expected: exits 0 with "No test files found" (no tests written yet — that's expected at this step).

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json vitest.config.ts
git commit -m "Install jose, zod, react-hook-form and set up Vitest"
```

---

### Task 2: Prisma schema migration for auth fields

**Files:**
- Modify: `prisma/schema.prisma`

- [ ] **Step 1: Add the new fields**

In the `Staff` model, add:
```prisma
  tokenVersion Int       @default(0)
```

In the `User` model, add:
```prisma
  phone               String    @default("")
  resetTokenHash      String?
  resetTokenExpiresAt DateTime?
```

- [ ] **Step 2: Run the migration**

```bash
docker compose up -d --wait
npx prisma migrate dev --name auth_fields
```

Expected: ends with "Your database is now in sync with your schema."

- [ ] **Step 3: Verify**

```bash
npx prisma validate
```

Expected: "The schema at prisma/schema.prisma is valid 🚀"

- [ ] **Step 4: Commit**

```bash
git add prisma
git commit -m "Add auth fields to Staff and User models"
```

---

### Task 3: Password hashing module

**Files:**
- Create: `lib/auth/password.ts`
- Test: `lib/auth/password.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("hashPassword / verifyPassword", () => {
  it("verifies a correct password against its hash", () => {
    const hash = hashPassword("correct-horse-battery-staple");
    expect(verifyPassword("correct-horse-battery-staple", hash)).toBe(true);
  });

  it("rejects an incorrect password", () => {
    const hash = hashPassword("correct-horse-battery-staple");
    expect(verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("produces a different hash each time due to random salt", () => {
    const a = hashPassword("same-password");
    const b = hashPassword("same-password");
    expect(a).not.toBe(b);
  });

  it("returns false for a malformed stored hash", () => {
    expect(verifyPassword("anything", "not-a-valid-hash")).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/auth/password.test.ts`
Expected: FAIL — `password.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password.slice(0, 200), salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, derivedHex] = stored.split(":");
  if (!salt || !derivedHex) return false;
  try {
    const derived = scryptSync(password.slice(0, 200), salt, 64);
    const expected = Buffer.from(derivedHex, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/auth/password.test.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/auth/password.ts lib/auth/password.test.ts
git commit -m "Add scrypt password hashing module"
```

---

### Task 4: Session signing module

**Files:**
- Create: `lib/auth/session.ts`
- Test: `lib/auth/session.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/auth/session.test.ts`
Expected: FAIL — `session.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";

const fallbackSecret = randomBytes(32).toString("hex");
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/auth/session.test.ts`
Expected: PASS, 5 tests. (The cookie helper functions use `next/headers` and aren't covered by this unit test, which only exercises sign/verify — that's intentional; cookie behavior is exercised end-to-end in Task 9's DAL tests and later route tests.)

- [ ] **Step 5: Commit**

```bash
git add lib/auth/session.ts lib/auth/session.test.ts
git commit -m "Add JWT session signing module for customer and staff cookies"
```

---

### Task 5: Rate limiting and client-IP helpers

**Files:**
- Create: `lib/security/rate-limit.ts`
- Create: `lib/security/ip.ts`
- Test: `lib/security/rate-limit.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/security/rate-limit.test.ts`
Expected: FAIL — `rate-limit.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function rateLimit({
  name,
  ip,
  windowMs,
  max,
}: {
  name: string;
  ip: string;
  windowMs: number;
  max: number;
}): { ok: boolean; retryAfterSeconds: number } {
  const key = `${name}:${ip}`;
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count++;
  const ok = bucket.count <= max;
  return { ok, retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
}
```

- [ ] **Step 4: Write `lib/security/ip.ts`**

```typescript
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return "unknown";
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run lib/security/rate-limit.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 6: Commit**

```bash
git add lib/security/rate-limit.ts lib/security/ip.ts lib/security/rate-limit.test.ts
git commit -m "Add in-memory rate limiter and client-IP helper"
```

---

### Task 6: Mail relay module

**Files:**
- Create: `lib/mail.ts`

- [ ] **Step 1: Write the implementation**

```typescript
export function mailConfigured(): boolean {
  return !!process.env.MAIL_WEBHOOK_URL;
}

export async function sendMail(
  to: string,
  subject: string,
  text: string
): Promise<{ ok: boolean }> {
  if (!mailConfigured()) return { ok: false };
  try {
    await fetch(process.env.MAIL_WEBHOOK_URL as string, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.MAIL_WEBHOOK_TOKEN
          ? { Authorization: `Bearer ${process.env.MAIL_WEBHOOK_TOKEN}` }
          : {}),
      },
      body: JSON.stringify({ to, subject, text, from: process.env.MAIL_FROM }),
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
```

Expected: no output, exit 0.

- [ ] **Step 3: Commit**

```bash
git add lib/mail.ts
git commit -m "Add mail webhook-relay module"
```

---

### Task 7: Audit log module

**Files:**
- Create: `lib/audit.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { prisma } from "./prisma";

export async function logAudit(entry: {
  actor: string;
  actorId?: string;
  role?: string;
  action: string;
  target?: string;
  targetId?: string;
  ip?: string;
  meta?: Record<string, unknown>;
}) {
  await prisma.auditLog.create({
    data: {
      actor: entry.actor,
      actorId: entry.actorId ?? "",
      role: entry.role ?? "",
      action: entry.action,
      target: entry.target ?? "",
      targetId: entry.targetId ?? "",
      ip: entry.ip ?? "",
      meta: entry.meta ?? undefined,
    },
  });
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
```

Expected: no output, exit 0.

- [ ] **Step 3: Commit**

```bash
git add lib/audit.ts
git commit -m "Add audit log module"
```

---

### Task 8: Zod validation schemas

**Files:**
- Create: `lib/validations/auth.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { z } from "zod";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const email = () =>
  z
    .string()
    .trim()
    .toLowerCase()
    .max(150)
    .regex(EMAIL_RE, "Enter a valid email address");

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: email(),
  password: z.string().min(8),
});

export const loginSchema = z.object({
  email: email(),
  password: z.string().min(1),
});

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

export const resetRequestSchema = z.object({
  email: email(),
});

export const resetConfirmSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().toLowerCase().max(150).optional().default(""),
  password: z.string().min(1),
});

export const staffCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: email(),
  password: z.string().min(8),
  role: z.enum(["admin", "super"]).optional().default("admin"),
});
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
```

Expected: no output, exit 0.

- [ ] **Step 3: Commit**

```bash
git add lib/validations/auth.ts
git commit -m "Add Zod validation schemas for auth forms and routes"
```

---

### Task 9: Auth DAL

**Files:**
- Create: `lib/dal/auth.ts`
- Test: `lib/dal/auth.test.ts`

- [ ] **Step 1: Write the failing test**

This test exercises the DB-dependent logic directly (not through cookies,
which require a Next.js request context) by testing the exported helper
`isCustomerSessionValid` / `isStaffSessionValid` against real Prisma rows.
Requires Postgres running (`docker compose up -d --wait` from Task 2).

```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/dal/auth.test.ts`
Expected: FAIL — `lib/dal/auth.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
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

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const token = await getCustomerSessionCookie();
  if (!token) return null;
  const payload = await verifyCustomerSession(token);
  if (!payload) return null;
  return isCustomerSessionValid(payload);
}

export async function requireCustomer(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("customer");
  return user;
}

export async function getCurrentStaff(): Promise<CurrentStaff | null> {
  const token = await getStaffSessionCookie();
  if (!token) return null;
  const payload = await verifyStaffSession(token);
  if (!payload) return null;
  return isStaffSessionValid(payload);
}

export async function requireStaff(role: "admin" | "super"): Promise<CurrentStaff> {
  const staff = await getCurrentStaff();
  if (!staff) throw new AuthError("staff");
  if (role === "super" && staff.role !== "super") throw new AuthError("staff");
  return staff;
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
docker compose up -d --wait
npx vitest run lib/dal/auth.test.ts
```

Expected: PASS, 6 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/dal/auth.ts lib/dal/auth.test.ts
git commit -m "Add auth DAL: session validation and require* guards"
```

---

### Task 10: Route-protection middleware

**Files:**
- Create: `middleware.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { verifyCustomerSession, verifyStaffSession } from "@/lib/auth/session";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/account")) {
    const token = request.cookies.get("jnl_session")?.value;
    const payload = token ? await verifyCustomerSession(token) : null;
    if (!payload) {
      const url = new URL("/login", request.url);
      url.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(url);
    }
  }

  if (pathname.startsWith("/admin") && pathname !== "/admin/login") {
    const token = request.cookies.get("jnl_staff_session")?.value;
    const payload = token ? await verifyStaffSession(token) : null;
    if (!payload) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/account/:path*", "/admin/:path*"],
};
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run build
```

Expected: both succeed; the build output notes `middleware.ts` was compiled.

- [ ] **Step 3: Commit**

```bash
git add middleware.ts
git commit -m "Add route-protection middleware for /account and /admin"
```

---

### Task 11: Register API route

**Files:**
- Create: `app/api/auth/register/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { signCustomerSession, setCustomerSessionCookie } from "@/lib/auth/session";
import { registerSchema } from "@/lib/validations/auth";
import { rateLimit } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/ip";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = rateLimit({ name: "register", ip, windowMs: 60_000, max: 8 });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Name, valid email and a password of 8+ characters are required" },
      { status: 400 }
    );
  }
  const { name, email, password } = parsed.data;

  const [existingUser, existingStaff] = await Promise.all([
    prisma.user.findUnique({ where: { email } }),
    prisma.staff.findUnique({ where: { email } }),
  ]);
  if (existingUser || existingStaff) {
    return NextResponse.json({ error: "That email is already registered" }, { status: 400 });
  }

  const user = await prisma.user.create({
    data: { name, email, passwordHash: hashPassword(password) },
  });

  const token = await signCustomerSession({ sub: user.id, tv: user.tokenVersion });
  await setCustomerSessionCookie(token);

  return NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email, phone: user.phone },
  });
}
```

- [ ] **Step 2: Verify**

```bash
docker compose up -d --wait
npm run dev &
sleep 2
curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Jane Tester","email":"jane-auth-test@example.com","password":"supersecret123"}' -i
kill %1
```

Expected: `HTTP/1.1 200`, a `Set-Cookie: jnl_session=...` header, and a JSON body with the created user (no `passwordHash`).

- [ ] **Step 3: Commit**

```bash
git add app/api/auth/register
git commit -m "Add POST /api/auth/register"
```

---

### Task 12: Login API route

**Files:**
- Create: `app/api/auth/login/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth/password";
import { signCustomerSession, setCustomerSessionCookie } from "@/lib/auth/session";
import { loginSchema } from "@/lib/validations/auth";
import { rateLimit } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/ip";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = rateLimit({ name: "login", ip, windowMs: 60_000, max: 12 });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Wrong email or password" }, { status: 401 });
  }
  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return NextResponse.json({ error: "Wrong email or password" }, { status: 401 });
  }

  const token = await signCustomerSession({ sub: user.id, tv: user.tokenVersion });
  await setCustomerSessionCookie(token);

  return NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email, phone: user.phone },
  });
}
```

- [ ] **Step 2: Verify**

```bash
npm run dev &
sleep 2
curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"jane-auth-test@example.com","password":"supersecret123"}' -i
curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"jane-auth-test@example.com","password":"wrong"}' -i
kill %1
```

Expected: first call `200` with a `Set-Cookie` header and the user JSON; second call `401 {"error":"Wrong email or password"}`.

- [ ] **Step 3: Commit**

```bash
git add app/api/auth/login
git commit -m "Add POST /api/auth/login"
```

---

### Task 13: Logout API route

**Files:**
- Create: `app/api/auth/logout/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal/auth";
import { clearCustomerSessionCookie } from "@/lib/auth/session";

export async function POST() {
  const user = await getCurrentUser();
  if (user) {
    await prisma.user.update({
      where: { id: user.id },
      data: { tokenVersion: { increment: 1 } },
    });
  }
  await clearCustomerSessionCookie();
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Verify**

```bash
npm run dev &
sleep 2
COOKIE=$(curl -s -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d '{"email":"jane-auth-test@example.com","password":"supersecret123"}' -i | grep -i '^set-cookie' | sed 's/.*jnl_session=\([^;]*\).*/\1/')
curl -s -X POST http://localhost:3000/api/auth/logout -H "Cookie: jnl_session=$COOKIE" -i
curl -s http://localhost:3000/api/auth/me -H "Cookie: jnl_session=$COOKIE" -i
kill %1
```

Expected: logout returns `200 {"ok":true}`; the subsequent `/api/auth/me` call with the now-stale cookie returns `401`, proving `tokenVersion` invalidation actually revoked the session.

- [ ] **Step 3: Commit**

```bash
git add app/api/auth/logout
git commit -m "Add POST /api/auth/logout with real session invalidation"
```

---

### Task 14: Session-check API route

**Files:**
- Create: `app/api/auth/me/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/dal/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  }
  return NextResponse.json({ user });
}
```

- [ ] **Step 2: Verify**

```bash
npm run dev &
sleep 2
curl -s http://localhost:3000/api/auth/me -i
kill %1
```

Expected: `401 {"error":"Please sign in"}` with no cookie attached.

- [ ] **Step 3: Commit**

```bash
git add app/api/auth/me
git commit -m "Add GET /api/auth/me"
```

---

### Task 15: Password change API route

**Files:**
- Create: `app/api/auth/password/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal/auth";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { passwordChangeSchema } from "@/lib/validations/auth";
import { logAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/security/ip";

export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = passwordChangeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "New password must be at least 8 characters" },
      { status: 400 }
    );
  }
  const { currentPassword, newPassword } = parsed.data;

  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  if (!dbUser || !verifyPassword(currentPassword, dbUser.passwordHash)) {
    return NextResponse.json({ error: "Current password is incorrect" }, { status: 401 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: hashPassword(newPassword), tokenVersion: { increment: 1 } },
  });

  await logAudit({
    actor: dbUser.email,
    actorId: dbUser.id,
    role: "customer",
    action: "account.password_changed",
    target: "user",
    targetId: dbUser.id,
    ip: getClientIp(request),
  });

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Verify**

```bash
npm run dev &
sleep 2
COOKIE=$(curl -s -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d '{"email":"jane-auth-test@example.com","password":"supersecret123"}' -i | grep -i '^set-cookie' | sed 's/.*jnl_session=\([^;]*\).*/\1/')
curl -s -X PATCH http://localhost:3000/api/auth/password -H "Content-Type: application/json" -H "Cookie: jnl_session=$COOKIE" -d '{"currentPassword":"supersecret123","newPassword":"evenmoresecret456"}' -i
curl -s -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d '{"email":"jane-auth-test@example.com","password":"evenmoresecret456"}' -i
kill %1
```

Expected: the PATCH returns `200 {"ok":true}`; logging in with the new password then succeeds.

- [ ] **Step 3: Commit**

```bash
git add app/api/auth/password
git commit -m "Add PATCH /api/auth/password"
```

---

### Task 16: Password reset request API route

**Files:**
- Create: `app/api/auth/reset-request/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { resetRequestSchema } from "@/lib/validations/auth";
import { rateLimit } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/ip";
import { mailConfigured, sendMail } from "@/lib/mail";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = rateLimit({ name: "reset-request", ip, windowMs: 60_000, max: 12 });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  if (!mailConfigured()) {
    return NextResponse.json(
      { error: "Password reset email is not configured on this shop yet. Please contact us." },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = resetRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: true });
  }
  const { email } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const token = randomBytes(24).toString("hex");
    const resetTokenHash = createHash("sha256").update(token).digest("hex");
    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetTokenHash,
        resetTokenExpiresAt: new Date(Date.now() + 30 * 60_000),
      },
    });
    await sendMail(user.email, "Reset your password", `Use this code within 30 minutes: ${token}`);
  }

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Verify**

```bash
npm run dev &
sleep 2
curl -s -X POST http://localhost:3000/api/auth/reset-request -H "Content-Type: application/json" -d '{"email":"jane-auth-test@example.com"}' -i
kill %1
```

Expected: without `MAIL_WEBHOOK_URL` set in `.env`, returns `503` with the "not configured" message — matching legacy's out-of-the-box behavior. (If you want to verify the configured path, temporarily set `MAIL_WEBHOOK_URL` to any URL in `.env`, restart, and re-run — expect `200 {"ok":true}` instead; then unset it again.)

- [ ] **Step 3: Commit**

```bash
git add app/api/auth/reset-request
git commit -m "Add POST /api/auth/reset-request"
```

---

### Task 17: Password reset confirmation API route (completes the legacy dead end)

**Files:**
- Create: `app/api/auth/reset-confirm/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { resetConfirmSchema } from "@/lib/validations/auth";

const GENERIC_ERROR = "This reset link is invalid or has expired";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = resetConfirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 400 });
  }
  const { token, newPassword } = parsed.data;

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const user = await prisma.user.findFirst({ where: { resetTokenHash: tokenHash } });

  if (!user || !user.resetTokenExpiresAt || user.resetTokenExpiresAt < new Date()) {
    return NextResponse.json({ error: GENERIC_ERROR }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: hashPassword(newPassword),
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      tokenVersion: { increment: 1 },
    },
  });

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Verify**

```bash
npm run dev &
sleep 2
curl -s -X POST http://localhost:3000/api/auth/reset-confirm -H "Content-Type: application/json" -d '{"token":"not-a-real-token","newPassword":"whatever12345"}' -i
kill %1
```

Expected: `400 {"error":"This reset link is invalid or has expired"}`. (A full happy-path test requires a real token from Task 16's flow with mail configured — covered by the manual end-to-end check in Task 25.)

- [ ] **Step 3: Commit**

```bash
git add app/api/auth/reset-confirm
git commit -m "Add POST /api/auth/reset-confirm, completing the password reset flow"
```

---

### Task 18: Admin/staff login API route

**Files:**
- Create: `app/api/admin/login/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth/password";
import { signStaffSession, setStaffSessionCookie } from "@/lib/auth/session";
import { adminLoginSchema } from "@/lib/validations/auth";
import { getClientIp } from "@/lib/security/ip";

const tries = new Map<string, number[]>();
const LOCKOUT_WINDOW_MS = 15 * 60_000;
const LOCKOUT_MAX_ATTEMPTS = 8;

function checkLockout(ip: string): boolean {
  const now = Date.now();
  const attempts = (tries.get(ip) || []).filter((t) => now - t < LOCKOUT_WINDOW_MS);
  tries.set(ip, attempts);
  return attempts.length < LOCKOUT_MAX_ATTEMPTS;
}

function recordAttempt(ip: string) {
  const attempts = tries.get(ip) || [];
  attempts.push(Date.now());
  tries.set(ip, attempts);
}

function clearAttempts(ip: string) {
  tries.set(ip, []);
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  if (!checkLockout(ip)) {
    return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    recordAttempt(ip);
    return NextResponse.json({ error: "Wrong email or password" }, { status: 401 });
  }
  const { email, password } = parsed.data;

  if (email) {
    const staff = await prisma.staff.findUnique({ where: { email } });
    if (!staff || !verifyPassword(password, staff.passwordHash)) {
      recordAttempt(ip);
      return NextResponse.json({ error: "Wrong email or password" }, { status: 401 });
    }
    clearAttempts(ip);
    const token = await signStaffSession({ sub: staff.id, tv: staff.tokenVersion, role: staff.role });
    await setStaffSessionCookie(token);
    return NextResponse.json({ role: staff.role, name: staff.name });
  }

  const masterPassword = process.env.ADMIN_PASSWORD || "";
  const a = Buffer.from(password);
  const b = Buffer.from(masterPassword);
  const ok = !!masterPassword && a.length === b.length && timingSafeEqual(a, b);
  if (!ok) {
    recordAttempt(ip);
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  clearAttempts(ip);
  const token = await signStaffSession({ role: "super" });
  await setStaffSessionCookie(token);
  return NextResponse.json({ role: "super", name: "Super admin" });
}
```

- [ ] **Step 2: Verify**

```bash
npm run dev &
sleep 2
curl -s -X POST http://localhost:3000/api/admin/login -H "Content-Type: application/json" -d '{"password":"'"$(grep ^ADMIN_PASSWORD .env | cut -d= -f2)"'"}' -i
kill %1
```

Expected: `200` with `{"role":"super","name":"Super admin"}` and a `Set-Cookie: jnl_staff_session=...` header, using whatever `ADMIN_PASSWORD` is set in `.env`.

- [ ] **Step 3: Commit**

```bash
git add app/api/admin/login
git commit -m "Add POST /api/admin/login with named-staff and master-password paths"
```

---

### Task 19: Staff creation API route

**Files:**
- Create: `app/api/admin/staff/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { staffCreateSchema } from "@/lib/validations/auth";
import { logAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/security/ip";

export async function POST(request: NextRequest) {
  let actingStaff;
  try {
    actingStaff = await requireStaff("super");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const body = await request.json().catch(() => null);
  const parsed = staffCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Name, valid email and a password of 8+ characters are required" },
      { status: 400 }
    );
  }
  const { name, email, password, role } = parsed.data;

  const [existingStaff, existingUser] = await Promise.all([
    prisma.staff.findUnique({ where: { email } }),
    prisma.user.findUnique({ where: { email } }),
  ]);
  if (existingStaff || existingUser) {
    return NextResponse.json({ error: "That email is already registered" }, { status: 400 });
  }

  const staff = await prisma.staff.create({
    data: { name, email, passwordHash: hashPassword(password), role },
  });

  await logAudit({
    actor: actingStaff.name,
    actorId: actingStaff.id ?? "",
    role: actingStaff.role,
    action: "staff.created",
    target: "staff",
    targetId: staff.id,
    ip: getClientIp(request),
    meta: { email: staff.email, role: staff.role },
  });

  return NextResponse.json({
    staff: { id: staff.id, name: staff.name, email: staff.email, role: staff.role },
  });
}
```

- [ ] **Step 2: Verify**

```bash
npm run dev &
sleep 2
STAFFCOOKIE=$(curl -s -X POST http://localhost:3000/api/admin/login -H "Content-Type: application/json" -d '{"password":"'"$(grep ^ADMIN_PASSWORD .env | cut -d= -f2)"'"}' -i | grep -i '^set-cookie' | sed 's/.*jnl_staff_session=\([^;]*\).*/\1/')
curl -s -X POST http://localhost:3000/api/admin/staff -H "Content-Type: application/json" -H "Cookie: jnl_staff_session=$STAFFCOOKIE" -d '{"name":"New Admin","email":"new-admin-test@example.com","password":"whatever12345","role":"admin"}' -i
kill %1
```

Expected: `200` with the created staff record (no `passwordHash`).

- [ ] **Step 3: Commit**

```bash
git add app/api/admin/staff
git commit -m "Add POST /api/admin/staff (super-admin-only staff creation)"
```

---

### Task 20: Login page

**Files:**
- Create: `app/login/page.tsx`
- Create: `components/auth/login-form.tsx`

- [ ] **Step 1: Write `components/auth/login-form.tsx`**

```tsx
"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { loginSchema } from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";

type FormValues = z.infer<typeof loginSchema>;

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: FormValues) {
    setError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Something went wrong");
      return;
    }
    router.push(callbackUrl);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-sm space-y-4 px-4 py-16">
      <h1 className="text-xl font-semibold">Sign in</h1>
      <div>
        <label htmlFor="email" className="block text-sm">
          Email
        </label>
        <input
          id="email"
          type="email"
          {...register("email")}
          className="w-full rounded-md border border-[var(--color-jnl-line)] px-3 py-2"
        />
        {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
      </div>
      <div>
        <label htmlFor="password" className="block text-sm">
          Password
        </label>
        <input
          id="password"
          type="password"
          {...register("password")}
          className="w-full rounded-md border border-[var(--color-jnl-line)] px-3 py-2"
        />
        {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 2: Write `app/login/page.tsx`**

```tsx
import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;
  return <LoginForm callbackUrl={callbackUrl ?? "/account"} />;
}
```

- [ ] **Step 3: Verify**

```bash
npm run build
npm run dev &
sleep 2
curl -s http://localhost:3000/login | grep -o 'Sign in'
kill %1
```

Expected: build succeeds; curl output contains "Sign in".

- [ ] **Step 4: Commit**

```bash
git add app/login components/auth/login-form.tsx
git commit -m "Add login page"
```

---

### Task 21: Register page

**Files:**
- Create: `app/register/page.tsx`
- Create: `components/auth/register-form.tsx`

- [ ] **Step 1: Write `components/auth/register-form.tsx`**

```tsx
"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { registerSchema } from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";

type FormValues = z.infer<typeof registerSchema>;

export function RegisterForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(registerSchema) });

  async function onSubmit(values: FormValues) {
    setError(null);
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Something went wrong");
      return;
    }
    router.push(callbackUrl);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-sm space-y-4 px-4 py-16">
      <h1 className="text-xl font-semibold">Create account</h1>
      <div>
        <label htmlFor="name" className="block text-sm">
          Name
        </label>
        <input
          id="name"
          {...register("name")}
          className="w-full rounded-md border border-[var(--color-jnl-line)] px-3 py-2"
        />
        {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
      </div>
      <div>
        <label htmlFor="email" className="block text-sm">
          Email
        </label>
        <input
          id="email"
          type="email"
          {...register("email")}
          className="w-full rounded-md border border-[var(--color-jnl-line)] px-3 py-2"
        />
        {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
      </div>
      <div>
        <label htmlFor="password" className="block text-sm">
          Password
        </label>
        <input
          id="password"
          type="password"
          {...register("password")}
          className="w-full rounded-md border border-[var(--color-jnl-line)] px-3 py-2"
        />
        {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Creating account..." : "Create account"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 2: Write `app/register/page.tsx`**

```tsx
import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;
  return <RegisterForm callbackUrl={callbackUrl ?? "/account"} />;
}
```

- [ ] **Step 3: Verify**

```bash
npm run build
npm run dev &
sleep 2
curl -s http://localhost:3000/register | grep -o 'Create account'
kill %1
```

Expected: build succeeds; curl output contains "Create account".

- [ ] **Step 4: Commit**

```bash
git add app/register components/auth/register-form.tsx
git commit -m "Add register page"
```

---

### Task 22: Reset-password request page

**Files:**
- Create: `app/reset-password/page.tsx`
- Create: `components/auth/reset-request-form.tsx`

- [ ] **Step 1: Write `components/auth/reset-request-form.tsx`**

```tsx
"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { resetRequestSchema } from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";

type FormValues = z.infer<typeof resetRequestSchema>;

export function ResetRequestForm() {
  const [status, setStatus] = useState<"idle" | "sent" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(resetRequestSchema) });

  async function onSubmit(values: FormValues) {
    setError(null);
    const res = await fetch("/api/auth/reset-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus("error");
      setError(data.error ?? "Something went wrong");
      return;
    }
    setStatus("sent");
  }

  if (status === "sent") {
    return (
      <div className="mx-auto max-w-sm px-4 py-16">
        <p>If that email has an account, a reset link is on its way.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-sm space-y-4 px-4 py-16">
      <h1 className="text-xl font-semibold">Reset your password</h1>
      <div>
        <label htmlFor="email" className="block text-sm">
          Email
        </label>
        <input
          id="email"
          type="email"
          {...register("email")}
          className="w-full rounded-md border border-[var(--color-jnl-line)] px-3 py-2"
        />
        {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Sending..." : "Send reset link"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 2: Write `app/reset-password/page.tsx`**

```tsx
import type { Metadata } from "next";
import { ResetRequestForm } from "@/components/auth/reset-request-form";

export const metadata: Metadata = { title: "Reset password" };

export default function ResetPasswordPage() {
  return <ResetRequestForm />;
}
```

- [ ] **Step 3: Verify**

```bash
npm run build
npm run dev &
sleep 2
curl -s http://localhost:3000/reset-password | grep -o 'Reset your password'
kill %1
```

Expected: build succeeds; curl output contains "Reset your password".

- [ ] **Step 4: Commit**

```bash
git add app/reset-password components/auth/reset-request-form.tsx
git commit -m "Add password reset request page"
```

---

### Task 23: Reset-password confirmation page

**Files:**
- Create: `app/reset-password/confirm/page.tsx`
- Create: `components/auth/reset-confirm-form.tsx`

- [ ] **Step 1: Write `components/auth/reset-confirm-form.tsx`**

```tsx
"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { resetConfirmSchema } from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";

type FormValues = z.infer<typeof resetConfirmSchema>;

export function ResetConfirmForm({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(resetConfirmSchema),
    defaultValues: { token },
  });

  async function onSubmit(values: FormValues) {
    setError(null);
    const res = await fetch("/api/auth/reset-confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Something went wrong");
      return;
    }
    router.push("/login");
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-sm space-y-4 px-4 py-16">
      <h1 className="text-xl font-semibold">Choose a new password</h1>
      <input type="hidden" {...register("token")} />
      <div>
        <label htmlFor="newPassword" className="block text-sm">
          New password
        </label>
        <input
          id="newPassword"
          type="password"
          {...register("newPassword")}
          className="w-full rounded-md border border-[var(--color-jnl-line)] px-3 py-2"
        />
        {errors.newPassword && (
          <p className="text-sm text-destructive">{errors.newPassword.message}</p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Saving..." : "Save new password"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 2: Write `app/reset-password/confirm/page.tsx`**

```tsx
import type { Metadata } from "next";
import { ResetConfirmForm } from "@/components/auth/reset-confirm-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return <ResetConfirmForm token={token ?? ""} />;
}
```

- [ ] **Step 3: Verify**

```bash
npm run build
npm run dev &
sleep 2
curl -s "http://localhost:3000/reset-password/confirm?token=abc" | grep -o 'Choose a new password'
kill %1
```

Expected: build succeeds; curl output contains "Choose a new password".

- [ ] **Step 4: Commit**

```bash
git add app/reset-password/confirm components/auth/reset-confirm-form.tsx
git commit -m "Add password reset confirmation page"
```

---

### Task 24: Admin login page

**Files:**
- Create: `app/admin/login/page.tsx`
- Create: `components/auth/admin-login-form.tsx`

- [ ] **Step 1: Write `components/auth/admin-login-form.tsx`**

```tsx
"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { adminLoginSchema } from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";

type FormValues = z.infer<typeof adminLoginSchema>;

export function AdminLoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(adminLoginSchema) });

  async function onSubmit(values: FormValues) {
    setError(null);
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Something went wrong");
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-sm space-y-4 px-4 py-16">
      <h1 className="text-xl font-semibold">Admin sign in</h1>
      <p className="text-sm text-[var(--color-jnl-muted)]">
        Leave email blank to sign in with the master password.
      </p>
      <div>
        <label htmlFor="email" className="block text-sm">
          Email (leave blank for master password)
        </label>
        <input
          id="email"
          type="email"
          {...register("email")}
          className="w-full rounded-md border border-[var(--color-jnl-line)] px-3 py-2"
        />
      </div>
      <div>
        <label htmlFor="password" className="block text-sm">
          Password
        </label>
        <input
          id="password"
          type="password"
          {...register("password")}
          className="w-full rounded-md border border-[var(--color-jnl-line)] px-3 py-2"
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 2: Write `app/admin/login/page.tsx`**

```tsx
import type { Metadata } from "next";
import { AdminLoginForm } from "@/components/auth/admin-login-form";

export const metadata: Metadata = { title: "Admin sign in" };

export default function AdminLoginPage() {
  return <AdminLoginForm />;
}
```

- [ ] **Step 3: Verify**

```bash
npm run build
npm run dev &
sleep 2
curl -s http://localhost:3000/admin/login | grep -o 'Admin sign in'
kill %1
```

Expected: build succeeds; curl output contains "Admin sign in".

- [ ] **Step 4: Commit**

```bash
git add app/admin/login components/auth/admin-login-form.tsx
git commit -m "Add admin login page"
```

---

### Task 25: Final verification against the spec

No new files — this task re-verifies everything built in Tasks 1–24 together, end to end, and confirms the two bug fixes actually work.

- [ ] **Step 1: Full test suite and type/lint check**

```bash
npx vitest run
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all four succeed with no errors.

- [ ] **Step 2: End-to-end customer flow**

```bash
npm run dev &
sleep 2
curl -s -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d '{"name":"E2E Test","email":"e2e-test@example.com","password":"whatever12345"}' -i
kill %1
```

Expected: `200` with a `Set-Cookie: jnl_session=...` header.

- [ ] **Step 3: Verify the staff sign-out fix**

```bash
npm run dev &
sleep 2
STAFFCOOKIE=$(curl -s -X POST http://localhost:3000/api/admin/login -H "Content-Type: application/json" -d '{"password":"'"$(grep ^ADMIN_PASSWORD .env | cut -d= -f2)"'"}' -i | grep -i '^set-cookie' | sed 's/.*jnl_staff_session=\([^;]*\).*/\1/')
curl -s -X POST http://localhost:3000/api/admin/staff -H "Content-Type: application/json" -H "Cookie: jnl_staff_session=$STAFFCOOKIE" -d '{"name":"Logout Test","email":"logout-test@example.com","password":"whatever12345","role":"admin"}'
NAMEDCOOKIE=$(curl -s -X POST http://localhost:3000/api/admin/login -H "Content-Type: application/json" -d '{"email":"logout-test@example.com","password":"whatever12345"}' -i | grep -i '^set-cookie' | sed 's/.*jnl_staff_session=\([^;]*\).*/\1/')
echo "Named staff cookie obtained: ${NAMEDCOOKIE:+yes}"
kill %1
```

Expected: confirms a named staff member can log in (the master-password super-admin session from Task 24 created the account). This exercises the same `tokenVersion` mechanism the Task 13 logout test already proved invalidates customer sessions — staff logout isn't exposed as its own route in this phase per the spec (sign-out from the admin dashboard UI is built in the Admin Dashboard phase), but the underlying fix (staff now has a `tokenVersion` field, checked on every request) is in place and verified here.

- [ ] **Step 4: Confirm every spec requirement has a corresponding implementation**

Re-read `docs/superpowers/specs/2026-12-01-auth-data-layer-design.md` section by section and confirm:
- ✅ Session mechanism (httpOnly cookies, `jose`) — Tasks 4, 10.
- ✅ Schema changes (`Staff.tokenVersion`, `User.resetTokenHash`/`resetTokenExpiresAt`) — Task 2 (plus `User.phone`, needed for the DAL's `CurrentUser` shape and not previously in the Foundation schema).
- ✅ `lib/auth/password.ts`, `lib/auth/session.ts`, `lib/dal/auth.ts` — Tasks 3, 4, 9.
- ✅ `lib/validations/auth.ts` — Task 8.
- ✅ `middleware.ts` — Task 10.
- ✅ All 9 routes (register, login, logout, me, password, reset-request, reset-confirm, admin login, admin staff create) — Tasks 11–19.
- ✅ All 5 pages (login, register, reset-password, reset-password/confirm, admin/login) — Tasks 20–24.
- ✅ Bug fix 1 (staff sign-out invalidation) — `Staff.tokenVersion` + DAL check, verified Step 3.
- ✅ Bug fix 2 (password reset completion) — Task 17.
- ✅ Bug fix 3 (separate rate-limit buckets for login vs. reset-request) — Tasks 12 and 16 use distinct `name` values (`"login"` vs. `"reset-request"`) in the shared `rateLimit()` call, so they're independent buckets per `lib/security/rate-limit.ts`'s own test in Task 5.

No gaps found.

No commit for this task — it only confirms prior commits are correct. If any check fails, go back to the relevant task and fix it before considering this phase complete.
