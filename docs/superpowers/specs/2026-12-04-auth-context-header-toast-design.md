# Auth Context, Header Auth UI & Toast Feedback — Design Spec

## Context

First of three specs decomposing a broader request (the other two:
Cloudinary product images, admin platform-settings CRUD). This spec
covers the client-side auth/UX layer: a React context so the UI reacts
instantly to login/register/logout instead of waiting on
`router.refresh()`, header links that switch between "Login/Register"
and "Account" based on auth state, cross-links between the auth pages,
and a `react-toastify`-based feedback layer retrofitted onto every
user-triggered fetch in the app that doesn't already redirect.

No schema changes. No new API routes — all auth endpoints
(`/api/auth/login`, `/register`, `/logout`, `/reset-request`,
`/reset-confirm`, `/password`) already exist and are reused as-is.

Depends on: Auth (`lib/dal/auth.ts`'s `getCurrentUser()`, already
`cache()`-wrapped), Cart (`lib/cart-merge.ts`'s
`mergeGuestCartAfterAuth()`, already built and reused as-is).

## Architecture

New dependency: `react-toastify`.

```
contexts/
  auth-context.tsx       -- AuthProvider + useAuth() hook (client)
components/layout/
  header-auth-links.tsx  -- Login/Register vs Account+SignOut (client)
  toast-viewport.tsx     -- mounts <ToastContainer /> once (client)
lib/
  toast.ts               -- showSuccess(msg) / showError(msg) wrapper
```

`app/layout.tsx` (currently a plain sync server component rendering
`<main>{children}</main>` + `<Footer />`, no `<Header />` of its own —
`Header`/`ShopHeader` are rendered by the nested `(subroot)`/`shop`
layouts) becomes `async`, calls `getCurrentUser()`, and wraps
`{children}` in `<AuthProvider initialUser={user}>`. It also renders
`<ToastViewport />` once, site-wide. Because `getCurrentUser()` is
`cache()`-wrapped, the nested layouts' own calls to it in the same
request are deduped — no extra DB round trip.

`AuthProvider` holds `user: CurrentUser | null` in `useState`,
initialized from the `initialUser` prop (same hydrate-once pattern as
the existing `CartHydrator`), and exposes through `useAuth()`:

- `user` — current value.
- `login({ email, password })` — `POST /api/auth/login`; on success,
  `setUser(data.user)`, call `mergeGuestCartAfterAuth()`, return
  `{ ok: true }`; on failure, `showError(data.error)`, return
  `{ ok: false, error }` (the form still needs the error to decide
  whether to stay on the page, even though the toast also fires).
- `register(values)` — same shape as `login`, hitting `/api/auth/register`.
- `logout()` — `POST /api/auth/logout`, `setUser(null)`,
  `showSuccess("Signed out")`.
- `setUser(user)` — direct escape hatch (unused by the flows in this
  spec but kept small/obvious rather than omitted, since
  `header-auth-links.tsx` and any future client code reading auth
  state need a way to react to a user object that already exists,
  e.g. a server-fetched value passed down after a non-auth action).

Forms (`LoginForm`, `RegisterForm`) stop calling `fetch` directly for
the request itself: they call `useAuth().login(...)` /
`.register(...)`, keep their existing Zod field-level errors inline,
and on `{ ok: true }` still do their own `router.push(callbackUrl)` +
`router.refresh()` (the refresh re-syncs server-rendered account-gated
pages; the context update makes the header change instantly without
waiting for it).

## Header auth UI

`header-auth-links.tsx` reads `useAuth().user`:

- `null` → renders `Login` and `Register` links.
- present → renders an `Account` link and a sign-out control that
  calls `useAuth().logout()`, then `router.push("/")` +
  `router.refresh()`.

Used inside both `components/layout/header.tsx` (currently: a static
nav with a plain `/account` link regardless of auth state — the
`/account` entry is removed from `NAV_LINKS` and replaced by this
component) and `components/shop/shop-header.tsx` (currently: a server
`getCurrentUser()` check that renders `Account` + the old
`SignOutButton` when logged in, and nothing when logged out — the
logged-out branch is the actual gap this closes). Both headers stay
server components otherwise (settings fetch, cart link, theme toggle
unchanged); only this one slice is client.

`components/shop/sign-out-button.tsx` and
`components/account/*` call sites of it are updated to go through
`useAuth().logout()` instead of their own `fetch("/api/auth/logout")`,
so there's one logout code path.

Admin (`/admin/*`) is out of scope here: `StaffSignOutButton` and
`admin-login-form.tsx` keep their own fetch calls — staff sessions are
a separate cookie/payload (`StaffSessionPayload`) from customer
sessions, the admin layout already does a server-side redirect check
on every request, and nothing in this request asks for reactive staff
UI. `admin-login-form.tsx` does still get a toast on error (see below),
just not the context.

## Auth page cross-linking

Each auth page gets a small link row under the form, all preserving
`?callbackUrl=` where one is present:

- **Login** (`/login`) → "Don't have an account? Create one" to
  `/register`, "Forgot your password?" to `/reset-password`.
- **Register** (`/register`) → "Already have an account? Sign in" to
  `/login`.
- **Reset request** (`/reset-password`) → "Remembered it? Sign in" to
  `/login`.
- **Reset confirm** (`/reset-password/confirm`) → "Back to sign in" to
  `/login` (it also already redirects there automatically on success;
  this covers someone who navigates away before finishing).

## Toast feedback retrofit

`lib/toast.ts` wraps `react-toastify`'s `toast.success`/`toast.error`
with one shared options object (position `top-right`, `autoClose`,
theme matched to the site's dark navy palette) so every call site
looks the same and a later visual tweak is one-line.

Rule applied uniformly: where a component currently renders a
request-level `{error && <p role="alert">{error}</p>}` block, that
block is removed and replaced with `showError(message)` at the same
call site; where an action succeeds with no redirect/navigation to
signal completion, `showSuccess(message)` is added. Zod field-level
errors (`errors.fieldName.message` under each input) are **not**
touched — they stay inline, since those are per-field validation, not
a response.

Call sites updated (grouped by area; all are user-triggered requests
with no existing feedback beyond an inline error, or the fetch being
retrofitted here is one that currently fails silently):

- **Auth**: `login-form.tsx`, `register-form.tsx` (error only — success
  is a redirect), `reset-request-form.tsx` ("Reset link sent" / error),
  `reset-confirm-form.tsx` ("Password updated" then redirect), `admin-login-form.tsx` (error only).
- **Account**: `profile-form.tsx` ("Profile updated"), `password-form.tsx`
  ("Password changed"), `cancel-order-button.tsx` ("Order cancelled"),
  `mark-notifications-read-button.tsx` ("Marked as read"),
  `order-payment-retry.tsx` (error on retry failure).
- **Checkout**: `app/(root)/(subroot)/checkout/page.tsx`,
  `sandbox-payment-panel.tsx` (error on failed submission — success is
  a redirect to the order page).
- **Admin**: `product-form.tsx` ("Product saved"), the delete action
  in `admin/products/page.tsx` ("Product deleted"), `invoice-form.tsx`,
  `fulfillment-form.tsx`, `tracking-form.tsx`, `quote-status-select.tsx`
  (each: "<Thing> updated" / error), `admin/invoices/page.tsx`'s action.
- **Marketing**: `message-form.tsx` ("Message sent"),
  `quote-form.tsx` ("Quote request sent").

Explicitly **excluded**, by design, not oversight:

- `components/shop/cart-server-sync.tsx` — a silent background PUT
  that already does `.catch(() => {})` on purpose (it's a
  best-effort sync of local cart state, not a user action with a
  result to report).
- `components/page-view-tracker.tsx` — an analytics ping, not
  user-facing.
- `lib/mail.ts` — server-side; has no UI to toast into.

## Error handling

Where a call site currently has no `.catch()` around its `fetch` (a
rejected promise — e.g. the network dropping — would be an unhandled
rejection today), one is added that calls `showError("Something went
wrong. Please try again.")`, matching the message style already used
by several forms' existing fallback text.

## Testing

No new component tests: the project's Vitest setup is Node-only
(`environment: "node"` in `vitest.config.ts`), there are zero existing
`.test.tsx` files, and this spec changes no server-side logic (DAL
functions, API routes, and validation schemas are all untouched —
every change is in client components and one new client context).
Verification is manual: login/register/logout flow, header flipping
between states without a full reload, toast appearance on each
retrofitted action (success and error), and the auth-page cross-links.

## Out of scope

- Admin/staff-side auth reactivity — `StaffSignOutButton` and the
  admin layout's server-side redirect check are untouched (see Header
  auth UI section).
- Cloudinary image upload and admin settings CRUD — separate specs.
- Any visual/design-system work beyond matching the existing toast
  theme to the site's navy palette.
