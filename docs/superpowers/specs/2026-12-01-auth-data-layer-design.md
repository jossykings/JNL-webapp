# Auth & Data Layer — Design Spec

## Context

This is phase 2 of the Express → Next.js migration (phase 1, Foundation, is complete:
Next.js scaffold, Tailwind v4 brand tokens, shadcn/ui, Prisma/Postgres, the
`lib/dal/*` data-access-layer pattern, and a header/footer shell wired to
seeded settings data).

This phase ports the legacy app's customer and staff authentication exactly
in business behavior, while swapping the session-delivery mechanism from
bearer tokens in `localStorage`/`sessionStorage` to httpOnly cookies, because
the new architecture's server components need to know who's signed in at
render time — `localStorage` doesn't exist on the server. Two legacy bugs are
fixed per the approved bug policy (fix bugs, don't port them): staff sign-out
now genuinely invalidates a session, and password reset gets a working
completion step (legacy only ever implemented half of it).

No new product features are introduced. Every validation rule, rate limit,
status code and error message below is taken directly from the legacy
behavioral research unless explicitly marked **(fixed)** or **(new
mechanism, same rule)**.

## Architecture

### Session mechanism

Two independent httpOnly cookies, never readable by client JS:

- `jnl_session` — customer session. Payload: `{ sub: userId, tv, exp }`.
- `jnl_staff_session` — staff/admin session. Payload: `{ sub: staffId, role, exp }`
  for named staff; `{ role: 'super', exp }` (no `sub`) for the blank-email
  master-password login, matching legacy's "no live DB check" behavior for
  that path exactly.

Both are signed JWTs (HS256) using [`jose`](https://github.com/panva/jose)
instead of legacy's hand-rolled HMAC — `jose` is a vetted, actively
maintained library that works in both Node and the Edge runtime, which
matters because route protection runs in Next.js Middleware (Edge). The
signing secret is the same `SECRET` env var legacy already uses; if unset, a
random secret is generated at process start — same "every restart invalidates
every session" behavior as legacy, surfaced with the same startup warning.

Cookie flags: `httpOnly`, `secure` (production only), `sameSite: 'lax'`,
`path: '/'`. `sameSite: 'lax'` plus the existing `Origin`-check middleware
(ported from `lib/security.js`'s `sameOrigin`, still applied to all mutating
routes) gives equivalent CSRF protection to legacy's cookie-free design,
without forcing every auth-aware page to be client-rendered.

Expiry: 30 days (customer), 24 hours (staff) — unchanged from legacy.

### DAL additions

- `lib/auth/password.ts` — `hashPassword()` / `verifyPassword()`, scrypt with
  a random 16-byte salt, stored as `"<saltHex>:<derivedKeyHex>"`. Same
  algorithm as legacy (Node's built-in `crypto.scrypt`, no new dependency).
- `lib/auth/session.ts` — sign/verify the two JWTs, read/write the two
  cookies via `next/headers`.
- `lib/dal/auth.ts` — the only module allowed to import `lib/prisma.ts` for
  auth concerns, per the Foundation DAL rule:
  - `getCurrentUser()` — verifies `jnl_session`, re-fetches the `User` row,
    checks `tokenVersion` matches the token's `tv` claim, returns `null` on
    any failure (expired, bad signature, account deleted, version mismatch).
  - `getCurrentStaff()` — same shape for `jnl_staff_session` against `Staff`;
    for the master-password token (`sub` absent), returns a synthetic
    `{ role: 'super', name: 'Super admin' }` with no live DB check, matching
    legacy.
  - `requireCustomer()` / `requireStaff(role)` — throw a typed error server
    components and API routes both catch to redirect/401 consistently.
- `lib/validations/auth.ts` — Zod schemas for register/login/password-change/
  reset-request/reset-confirm, shared between the React Hook Form pages and
  the API route handlers that re-validate server-side.
- `middleware.ts` — redirects unauthenticated requests away from `/account/*`
  to `/login?callbackUrl=...`, and away from `/admin/*` (except
  `/admin/login`) to `/admin/login`. Reads the cookies directly (Edge-safe
  via `jose`); this is a fast, optimistic check — every protected server
  component and API route still re-verifies via the DAL, so middleware is a
  UX redirect, not the security boundary.

### Schema changes (Prisma)

Two additions to the Foundation schema, via a new migration:

```prisma
model Staff {
  // ...existing fields...
  tokenVersion Int @default(0)   // new — enables real sign-out invalidation
}

model User {
  // ...existing fields...
  resetTokenHash      String?     // new — SHA-256 of the reset token, never the raw token
  resetTokenExpiresAt DateTime?   // new
}
```

## Routes & Pages

**Pages** (App Router, Server Components where no interactivity is needed;
forms are the only client components, using `react-hook-form` + the shared
Zod schemas):

| Path | Purpose |
|---|---|
| `/login` | Customer sign-in. Accepts `?callbackUrl=` to return to after success (hook for the later Checkout phase's "guest → create account → back to checkout" flow). |
| `/register` | Customer sign-up. Same `callbackUrl` support. |
| `/reset-password` | Request a reset email. |
| `/reset-password/confirm` | **(new, completes a legacy dead end)** Accepts `?token=`, lets the user set a new password. |
| `/admin/login` | Staff/admin sign-in (named staff email+password, or blank-email + master password). |

**API routes** (`app/api/**/route.ts`, each a thin wrapper calling the DAL/
`lib/auth/*`, mirroring legacy's exact validation and status codes):

| Route | Method | Behavior (unchanged from legacy unless marked) |
|---|---|---|
| `/api/auth/register` | POST | Name required; email via the same regex (`/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/`, ≤150 chars); password ≥8 chars (no upper bound check, truncated to 200 before hashing — same as legacy); email uniqueness checked across both `User` and `Staff`; `400` with `"Name, valid email and a password of 8+ characters are required"` / `"That email is already registered"`. On success: sets `jnl_session` cookie, returns the user. Rate limit: 8/min/IP. |
| `/api/auth/login` | POST | Same uniform `401 "Wrong email or password"` whether the email doesn't exist or the password is wrong. Rate limit: 12/min/IP **(fixed: own bucket, not shared with reset-request)**. |
| `/api/auth/logout` | POST | Bumps `User.tokenVersion` (as legacy does) — invalidates every outstanding customer session, not just this one. Clears the cookie. |
| `/api/auth/me` | GET | Returns the live `User` row via `getCurrentUser()`; `401` if no valid session. |
| `/api/auth/password` | PATCH | Requires `currentPassword` to verify correctly (`401 "Current password is incorrect"` otherwise); `newPassword` ≥8 chars; bumps `tokenVersion` (invalidates other sessions, matching legacy); audit-logged as `account.password_changed`. |
| `/api/auth/reset-request` | POST | Always responds `200 {ok:true}` regardless of whether the email exists (user-enumeration-safe, same as legacy). Generates a 24-byte random token, stores only its SHA-256 hash + a 30-minute expiry on `User`, emails the raw token via the same webhook-relay mechanism as legacy (`lib/mail.ts`, POSTs to `MAIL_WEBHOOK_URL` if configured). Returns `503` if no mail webhook is configured, same as legacy. Rate limit: 12/min/IP, **own bucket**. |
| `/api/auth/reset-confirm` | POST | **(new — completes the legacy dead end)** Accepts `{ token, newPassword }`. Hashes the submitted token, compares to `User.resetTokenHash` with a timing-safe check, verifies `resetTokenExpiresAt` hasn't passed, requires `newPassword` ≥8 chars. On success: hashes the new password, clears the reset fields, bumps `tokenVersion`, returns `200`. On failure (no match, expired, bad password): `400` with a generic "This reset link is invalid or has expired" (doesn't distinguish the reasons, to avoid leaking token-guessing feedback). |
| `/api/admin/login` | POST | Two paths exactly as legacy: named staff (email+password, scrypt-verified against `Staff.passwordHash`) or blank-email master-password (timing-safe compare against `ADMIN_PASSWORD` env var, length-checked first). 24h session either way. Bespoke in-memory lockout: 8 attempts / 15 minutes per IP, reset on success — same as legacy, same `429 "Too many attempts. Try again later."` message, kept separate from the generic rate-limit middleware as legacy does. |
| `/api/admin/staff` | POST | Create a staff account — `super` only. Name/email/password validated identically to registration; email uniqueness checked against both `Staff` and `User`; `role` coerced to `'admin'` unless exactly `'super'`. *(Full staff management — list/role-change/remove — is speced in the Admin Dashboard phase; this route is included here since account creation is an auth-domain concern and later phases depend on it existing.)* |

## Security properties preserved

- Scrypt password hashing, 16-byte random salt, timing-safe verification.
- Timing-safe comparisons everywhere a secret is checked (session signature, password hash, reset token hash, master admin password).
- User-enumeration resistance on login and reset-request (identical responses regardless of account existence).
- `tokenVersion`-based revocation for customers (unchanged) and now staff (fixed).
- Audit log entries: `account.password_changed`, `staff.created` (others — role change, removal — land in the Admin Dashboard phase spec alongside the rest of staff management).
- `Origin` header check on all mutating routes (ported from `lib/security.js`), unchanged.

## Bug fixes applied (per approved policy)

1. **Staff sign-out now invalidates the session** — `Staff.tokenVersion` added; admin logout bumps it, `getCurrentStaff()` checks it. Legacy's staff logout was purely client-side and left the bearer token valid for up to 24h after "signing out."
2. **Password reset is now completable** — `/reset-password/confirm` page + `/api/auth/reset-confirm` route added. Legacy generated and stored a reset token but had no UI or endpoint to redeem it.
3. **Login and reset-request get separate rate-limit buckets.** Legacy accidentally shared one 12/min bucket between the two unrelated routes (both used the same limiter instance/name).

## Out of scope (belongs to later phases)

- Guest-cart-to-account merging on login/register — the auth pages will support it via a callback hook, but the merge endpoint and logic are speced in the Shop & Cart phase.
- The "checkout requires an account" redirect wall — speced in the Checkout & Payments phase; this phase only ensures `/login`/`/register` accept and honor `callbackUrl`.
- Staff list/role-change/remove, and the full Customers-tab report — speced in the Admin Dashboard phase.

## Testing

This is the first phase with real security-sensitive logic worth unit-testing
(password hashing, token signing/verification, rate limiting, reset-token
matching). **Vitest is introduced in this phase** — the Foundation spec
deliberately deferred adding a test runner until a phase needed one; this is
that phase. Unit tests cover `lib/auth/password.ts`, `lib/auth/session.ts`,
and the reset-token hash/expiry logic in `lib/dal/auth.ts`. API routes get
integration-style tests against a test Postgres database (reusing the
Foundation phase's Docker Compose setup).
