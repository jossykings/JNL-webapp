# Auth Context, Header Auth UI & Toast Feedback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the client-side UI a live auth state (via a React context) so the header, sign-out, and auth forms react instantly to login/register/logout instead of waiting on a full `router.refresh()`, and retrofit `react-toastify` feedback onto every user-triggered request in the app that doesn't already redirect.

**Architecture:** A new `AuthProvider` (React context) is seeded server-side in the root layout with `getCurrentUser()` and exposes `login`/`register`/`logout` methods that wrap the existing `/api/auth/*` routes. A small `header-auth-links.tsx` client component reads that context inside the two existing server-rendered headers. A thin `lib/toast.ts` wrapper over `react-toastify` is called from every form/button across auth, account, checkout, admin, and marketing — replacing request-level `{error && <p>}` blocks that have no other purpose, while leaving Zod field-level errors and any error state that drives alternate UI (e.g. the payment-retry panel) untouched.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Zustand (cart only), react-hook-form + Zod, `react-toastify` (new dependency).

---

## Task 1: Install react-toastify

**Files:**
- Modify: `package.json`, `package-lock.json`

- [ ] **Step 1: Install the package**

Run: `npm install react-toastify`
Expected: `package.json` gains a `"react-toastify": "^..."` entry under `dependencies`, `package-lock.json` updates.

- [ ] **Step 2: Verify it installed cleanly**

Run: `npm ls react-toastify`
Expected: prints the installed version with no `UNMET DEPENDENCY` / peer-dependency error (React 19 is supported by current `react-toastify` releases).

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add react-toastify dependency"
```

---

## Task 2: Toast helper, viewport, and brand styling

**Files:**
- Create: `lib/toast.ts`
- Create: `components/layout/toast-viewport.tsx`
- Modify: `app/globals.css`

- [ ] **Step 1: Create the toast helper**

Create `lib/toast.ts`:

```ts
import { toast, type ToastOptions } from "react-toastify";

const DEFAULT_OPTIONS: ToastOptions = {
  position: "top-right",
  autoClose: 4000,
  theme: "colored",
};

export function showSuccess(message: string): void {
  toast.success(message, DEFAULT_OPTIONS);
}

export function showError(message: string): void {
  toast.error(message, DEFAULT_OPTIONS);
}
```

- [ ] **Step 2: Create the viewport component**

Create `components/layout/toast-viewport.tsx`:

```tsx
"use client";

import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

export function ToastViewport() {
  return <ToastContainer position="top-right" autoClose={4000} theme="colored" />;
}
```

- [ ] **Step 3: Tint the toast colors to the site's navy/orange brand**

Append to the end of `app/globals.css` (after the existing `body { ... }` block):

```css

.Toastify__toast {
  font-family: inherit;
  border-radius: 0.5rem;
}

.Toastify__toast--success {
  background: var(--jnl-navy);
  color: #ffffff;
}

.Toastify__toast--error {
  background: var(--jnl-accent);
  color: #ffffff;
}
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors referencing `lib/toast.ts` or `toast-viewport.tsx`.

- [ ] **Step 5: Commit**

```bash
git add lib/toast.ts components/layout/toast-viewport.tsx app/globals.css
git commit -m "feat: add react-toastify helper, viewport, and brand styling"
```

---

## Task 3: AuthProvider context

**Files:**
- Create: `contexts/auth-context.tsx`

- [ ] **Step 1: Create the context**

Create `contexts/auth-context.tsx`:

```tsx
"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { mergeGuestCartAfterAuth } from "@/lib/cart-merge";
import { showError, showSuccess } from "@/lib/toast";

export type AuthUser = { id: string; name: string; email: string; phone: string };

export type AuthResult = { ok: true } | { ok: false; error: string };

type AuthContextValue = {
  user: AuthUser | null;
  login: (values: { email: string; password: string }) => Promise<AuthResult>;
  register: (values: { name: string; email: string; password: string }) => Promise<AuthResult>;
  logout: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  initialUser,
  children,
}: {
  initialUser: AuthUser | null;
  children: ReactNode;
}) {
  const [user, setUser] = useState<AuthUser | null>(initialUser);

  const login = useCallback(
    async (values: { email: string; password: string }): Promise<AuthResult> => {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const error = data?.error ?? "Something went wrong";
        showError(error);
        return { ok: false, error };
      }
      setUser(data.user);
      await mergeGuestCartAfterAuth();
      return { ok: true };
    },
    []
  );

  const register = useCallback(
    async (values: { name: string; email: string; password: string }): Promise<AuthResult> => {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const error = data?.error ?? "Something went wrong";
        showError(error);
        return { ok: false, error };
      }
      setUser(data.user);
      await mergeGuestCartAfterAuth();
      return { ok: true };
    },
    []
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    showSuccess("Signed out");
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, register, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors. (`mergeGuestCartAfterAuth` already exists at `lib/cart-merge.ts` and is reused as-is.)

- [ ] **Step 3: Commit**

```bash
git add contexts/auth-context.tsx
git commit -m "feat: add AuthProvider context for client-side auth state"
```

---

## Task 4: Wire AuthProvider and the toast viewport into the root layout

**Files:**
- Modify: `app/layout.tsx`

- [ ] **Step 1: Replace the file**

`app/layout.tsx` currently imports `Header` but never renders it (the nested `(root)/(subroot)/layout.tsx` and `(root)/shop/layout.tsx` each render their own header) — that import is dead and is dropped here. Replace the entire contents of `app/layout.tsx` with:

```tsx
import type { Metadata } from "next";
import "./globals.css";
import { getCurrentUser } from "@/lib/dal/auth";
import { AuthProvider } from "@/contexts/auth-context";
import { Footer } from "@/components/layout/footer";
import { PageViewTracker } from "@/components/page-view-tracker";
import { ToastViewport } from "@/components/layout/toast-viewport";

const THEME_INIT_SCRIPT = `
try {
  var t = localStorage.getItem('theme');
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch (e) {}
`;

export const metadata: Metadata = {
  title: "Joneli Industries Inc.",
  description: "Project engineering, distribution and procurement.",
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <AuthProvider initialUser={user}>
          <PageViewTracker />
          <main>{children}</main>
          <Footer />
          <ToastViewport />
        </AuthProvider>
      </body>
    </html>
  );
}
```

Note: `PageViewTracker` moved here from the nested `(subroot)` layout's render tree is **not** happening — leave `(root)/(subroot)/layout.tsx` exactly as it is; it renders its own `<PageViewTracker />` already. Adding one here too means it fires twice on `(subroot)` pages. Re-check after pasting: **remove** the `<PageViewTracker />` line and its import from the snippet above — this layout should only add `AuthProvider` and `ToastViewport`. The corrected file is:

```tsx
import type { Metadata } from "next";
import "./globals.css";
import { getCurrentUser } from "@/lib/dal/auth";
import { AuthProvider } from "@/contexts/auth-context";
import { Footer } from "@/components/layout/footer";
import { ToastViewport } from "@/components/layout/toast-viewport";

const THEME_INIT_SCRIPT = `
try {
  var t = localStorage.getItem('theme');
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch (e) {}
`;

export const metadata: Metadata = {
  title: "Joneli Industries Inc.",
  description: "Project engineering, distribution and procurement.",
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <AuthProvider initialUser={user}>
          <main>{children}</main>
          <Footer />
          <ToastViewport />
        </AuthProvider>
      </body>
    </html>
  );
}
```

Use this corrected version.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manually verify no double page-view tracking**

Run: `npm run dev`, open `/` in a browser, open devtools Network tab, confirm `/api/track` fires exactly once per page load (it was already firing once from `(subroot)/layout.tsx`'s own `<PageViewTracker />`).

- [ ] **Step 4: Commit**

```bash
git add app/layout.tsx
git commit -m "feat: wrap the app in AuthProvider and mount the toast viewport"
```

---

## Task 5: Header auth links component

**Files:**
- Create: `components/layout/header-auth-links.tsx`

- [ ] **Step 1: Create the component**

Create `components/layout/header-auth-links.tsx`:

```tsx
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";

export function HeaderAuthLinks() {
  const { user, logout } = useAuth();
  const router = useRouter();

  async function handleSignOut() {
    await logout();
    router.push("/");
    router.refresh();
  }

  if (!user) {
    return (
      <>
        <Link href="/login" className="text-sm">
          Login
        </Link>
        <Link href="/register" className="text-sm">
          Register
        </Link>
      </>
    );
  }

  return (
    <>
      <Link href="/account" className="text-sm">
        Account
      </Link>
      <button type="button" onClick={handleSignOut} className="text-sm">
        Sign out
      </button>
    </>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add components/layout/header-auth-links.tsx
git commit -m "feat: add HeaderAuthLinks client component"
```

---

## Task 6: Update the main site Header

**Files:**
- Modify: `components/layout/header.tsx`

- [ ] **Step 1: Replace the file**

Replace the entire contents of `components/layout/header.tsx` with:

```tsx
import Link from "next/link";
import { getSettingsForHeader } from "@/lib/dal/settings";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { MobileMenu, type NavLink } from "@/components/layout/mobile-menu";
import { HeaderAuthLinks } from "@/components/layout/header-auth-links";

const NAV_LINKS: NavLink[] = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/engineering", label: "Project Engineering" },
  { href: "/shop", label: "JNL Shop" },
  { href: "/contact", label: "Contact" },
];

export async function Header() {
  const settings = await getSettingsForHeader();

  return (
    <header className="border-b border-jnl-line bg-jnl-navy text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="font-semibold">
          {settings.name}
        </Link>
        <nav className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="text-sm">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <HeaderAuthLinks />
          <ThemeToggle />
          <MobileMenu links={NAV_LINKS} />
        </div>
      </div>
    </header>
  );
}
```

`/account` is removed from `NAV_LINKS` (it's now covered by `HeaderAuthLinks`, which is always visible — same pattern as `ThemeToggle` already being outside the `hidden md:flex` nav, so it's not lost on mobile).

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manually verify**

Run: `npm run dev`, visit `/about` (uses the main `Header`) signed out — confirm "Login" and "Register" links appear and navigate correctly. Sign in, revisit `/about` — confirm "Account" and "Sign out" appear instead, with no full page reload needed for the switch (it should already reflect post-login without a manual refresh, since the header reads the context that `login()` just updated — though this specific page's `Header` won't re-render until its own next navigation, since it's a server component rendered once per request; the live update is visible on any client-rendered usage of `useAuth()` elsewhere on the same page, and confirmed fully once `router.refresh()` runs after login, which `LoginForm` still calls).

- [ ] **Step 4: Commit**

```bash
git add components/layout/header.tsx
git commit -m "feat: show login/register or account in the main header"
```

---

## Task 7: Update ShopHeader

**Files:**
- Modify: `components/shop/shop-header.tsx`

- [ ] **Step 1: Replace the file**

Replace the entire contents of `components/shop/shop-header.tsx` with:

```tsx
import Link from "next/link";
import { getSettingsForHeader } from "@/lib/dal/settings";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { HeaderAuthLinks } from "@/components/layout/header-auth-links";
import { CartLink } from "./cart-link";

export async function ShopHeader() {
  const settings = await getSettingsForHeader();

  return (
    <header className="sticky top-0 z-20 border-b border-jnl-line bg-jnl-navy text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="font-semibold">
          {settings.name}
        </Link>
        <span className="text-sm font-semibold uppercase tracking-wide">JNL SHOP</span>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <HeaderAuthLinks />
          <CartLink />
        </div>
      </div>
    </header>
  );
}
```

This drops the `getCurrentUser` call (no longer needed — `HeaderAuthLinks` reads the client context instead) and the direct `SignOutButton` import (now handled inside `HeaderAuthLinks`). `SignOutButton` itself is **not** deleted — it's still used by `app/(root)/(subroot)/account/layout.tsx` — see Task 8.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manually verify**

Run: `npm run dev`, visit `/shop` signed out — confirm "Login"/"Register" now appear (previously nothing showed here when signed out). Sign in, revisit `/shop` — confirm "Account"/"Sign out" appear and the cart link is still present.

- [ ] **Step 4: Commit**

```bash
git add components/shop/shop-header.tsx
git commit -m "feat: show login/register in the shop header when signed out"
```

---

## Task 8: Update the shop SignOutButton to use the context

**Files:**
- Modify: `components/shop/sign-out-button.tsx`

- [ ] **Step 1: Replace the file**

Replace the entire contents of `components/shop/sign-out-button.tsx` with:

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  const router = useRouter();
  const { logout } = useAuth();

  async function handleClick() {
    await logout();
    router.push("/");
    router.refresh();
  }

  return (
    <Button type="button" variant="ghost" size="sm" onClick={handleClick}>
      Sign out
    </Button>
  );
}
```

This is used directly by `app/(root)/(subroot)/account/layout.tsx` ("Hello, {name}" bar) — no changes needed there, it just gets the context-aware version automatically.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manually verify**

Run: `npm run dev`, sign in, go to `/account`, click "Sign out" in the account header bar — confirm a "Signed out" toast appears and you land on `/`.

- [ ] **Step 4: Commit**

```bash
git add components/shop/sign-out-button.tsx
git commit -m "feat: route the shop sign-out button through AuthProvider"
```

---

## Task 9: Login form — use the context, add cross-link

**Files:**
- Modify: `components/auth/login-form.tsx`

- [ ] **Step 1: Replace the file**

Replace the entire contents of `components/auth/login-form.tsx` with:

```tsx
"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { z } from "zod";
import { loginSchema } from "@/lib/validations/auth";
import { safeCallbackUrl } from "@/lib/security/safe-redirect";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";

type FormValues = z.infer<typeof loginSchema>;

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const { login } = useAuth();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: FormValues) {
    const result = await login(values);
    if (!result.ok) return;
    router.push(safeCallbackUrl(callbackUrl));
    router.refresh();
  }

  const registerHref = `/register${callbackUrl ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`;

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
          className="w-full rounded-md border border-jnl-line px-3 py-2"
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
          className="w-full rounded-md border border-jnl-line px-3 py-2"
        />
        {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
      </div>
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Signing in..." : "Sign in"}
      </Button>
      <div className="space-y-1 text-sm">
        <p>
          Don&apos;t have an account?{" "}
          <Link href={registerHref} className="font-medium text-jnl-accent">
            Create one
          </Link>
        </p>
        <p>
          <Link href="/reset-password" className="font-medium text-jnl-accent">
            Forgot your password?
          </Link>
        </p>
      </div>
    </form>
  );
}
```

The local `error` state and its `<p role="alert">` block are removed — `login()` already calls `showError(...)` internally on failure, so showing it twice would be redundant.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manually verify**

Run: `npm run dev`, visit `/login`. Submit wrong credentials — confirm an error toast appears (and the form stays, no inline duplicate message). Click "Create one" — confirm it goes to `/register`. Click "Forgot your password?" — confirm it goes to `/reset-password`. Log in with correct credentials — confirm you land on the callback URL (or `/`) and the header (Task 6/7) now shows "Account"/"Sign out".

- [ ] **Step 4: Commit**

```bash
git add components/auth/login-form.tsx
git commit -m "feat: route login through AuthProvider and link to register/reset-password"
```

---

## Task 10: Register form — use the context, add cross-link

**Files:**
- Modify: `components/auth/register-form.tsx`

- [ ] **Step 1: Replace the file**

Replace the entire contents of `components/auth/register-form.tsx` with:

```tsx
"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { z } from "zod";
import { registerSchema } from "@/lib/validations/auth";
import { safeCallbackUrl } from "@/lib/security/safe-redirect";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";

type FormValues = z.infer<typeof registerSchema>;

export function RegisterForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const { register: registerUser } = useAuth();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(registerSchema) });

  async function onSubmit(values: FormValues) {
    const result = await registerUser(values);
    if (!result.ok) return;
    router.push(safeCallbackUrl(callbackUrl));
    router.refresh();
  }

  const loginHref = `/login${callbackUrl ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`;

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
          className="w-full rounded-md border border-jnl-line px-3 py-2"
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
          className="w-full rounded-md border border-jnl-line px-3 py-2"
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
          className="w-full rounded-md border border-jnl-line px-3 py-2"
        />
        {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
      </div>
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Creating account..." : "Create account"}
      </Button>
      <p className="text-sm">
        Already have an account?{" "}
        <Link href={loginHref} className="font-medium text-jnl-accent">
          Sign in
        </Link>
      </p>
    </form>
  );
}
```

The context's `register` method is destructured as `registerUser` to avoid clashing with react-hook-form's `register`.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manually verify**

Run: `npm run dev`, visit `/register`. Click "Sign in" — confirm it goes to `/login`. Register a brand-new account — confirm success redirects and the header reflects the signed-in state.

- [ ] **Step 4: Commit**

```bash
git add components/auth/register-form.tsx
git commit -m "feat: route register through AuthProvider and link to login"
```

---

## Task 11: Reset-request form — toast, add cross-link

**Files:**
- Modify: `components/auth/reset-request-form.tsx`

- [ ] **Step 1: Replace the file**

Replace the entire contents of `components/auth/reset-request-form.tsx` with:

```tsx
"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import type { z } from "zod";
import { resetRequestSchema } from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

type FormValues = z.infer<typeof resetRequestSchema>;

export function ResetRequestForm() {
  const [status, setStatus] = useState<"idle" | "sent">("idle");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(resetRequestSchema) });

  async function onSubmit(values: FormValues) {
    const res = await fetch("/api/auth/reset-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showError(data?.error ?? "Something went wrong");
      return;
    }
    showSuccess("Reset link sent — check your inbox");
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
          className="w-full rounded-md border border-jnl-line px-3 py-2"
        />
        {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
      </div>
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Sending..." : "Send reset link"}
      </Button>
      <p className="text-sm">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-jnl-accent">
          Sign in
        </Link>
      </p>
    </form>
  );
}
```

The `error` state is dropped entirely (its only use was the now-toasted request error); `status` keeps just `"idle" | "sent"` since that's what drives which UI renders.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manually verify**

Run: `npm run dev`, visit `/reset-password`. Click "Sign in" — confirm it goes to `/login`. Submit a valid-looking email — confirm a success toast appears and the confirmation screen replaces the form.

- [ ] **Step 4: Commit**

```bash
git add components/auth/reset-request-form.tsx
git commit -m "feat: add toast feedback and sign-in link to reset-request form"
```

---

## Task 12: Reset-confirm form — toast, add cross-link

**Files:**
- Modify: `components/auth/reset-confirm-form.tsx`

- [ ] **Step 1: Replace the file**

Replace the entire contents of `components/auth/reset-confirm-form.tsx` with:

```tsx
"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { z } from "zod";
import { resetConfirmSchema } from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

type FormValues = z.infer<typeof resetConfirmSchema>;

export function ResetConfirmForm({ token }: { token: string }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(resetConfirmSchema),
    defaultValues: { token },
  });

  async function onSubmit(values: FormValues) {
    const res = await fetch("/api/auth/reset-confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showError(data?.error ?? "Something went wrong");
      return;
    }
    showSuccess("Password updated — sign in with your new password");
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
          className="w-full rounded-md border border-jnl-line px-3 py-2"
        />
        {errors.newPassword && (
          <p className="text-sm text-destructive">{errors.newPassword.message}</p>
        )}
      </div>
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Saving..." : "Save new password"}
      </Button>
      <p className="text-sm">
        <Link href="/login" className="font-medium text-jnl-accent">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manually verify**

Run: `npm run dev`. Request a reset link for a real test account (check the DB/mail log per existing dev setup for the token), visit `/reset-password/confirm?token=...`, submit a new password — confirm a success toast and redirect to `/login`. Visit the page again and click "Back to sign in" without submitting — confirm it goes to `/login`.

- [ ] **Step 4: Commit**

```bash
git add components/auth/reset-confirm-form.tsx
git commit -m "feat: add toast feedback and sign-in link to reset-confirm form"
```

---

## Task 13: Admin login form — toast on error

**Files:**
- Modify: `components/auth/admin-login-form.tsx`

- [ ] **Step 1: Replace the file**

Replace the entire contents of `components/auth/admin-login-form.tsx` with:

```tsx
"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { adminLoginSchema } from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";
import { showError } from "@/lib/toast";

type FormValues = z.infer<typeof adminLoginSchema>;

export function AdminLoginForm() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<z.input<typeof adminLoginSchema>, unknown, FormValues>({
    resolver: zodResolver(adminLoginSchema),
  });

  async function onSubmit(values: FormValues) {
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showError(data?.error ?? "Something went wrong");
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-sm space-y-4 px-4 py-16">
      <h1 className="text-xl font-semibold">Admin sign in</h1>
      <p className="text-sm text-jnl-muted">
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
          className="w-full rounded-md border border-jnl-line px-3 py-2"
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
          className="w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </div>
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}
```

No `AuthProvider`/cross-link here deliberately — staff sessions are a separate realm (see the spec's "Out of scope" note).

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Manually verify**

Run: `npm run dev`, visit `/admin/login`, submit a wrong password — confirm an error toast appears.

- [ ] **Step 4: Commit**

```bash
git add components/auth/admin-login-form.tsx
git commit -m "feat: add toast feedback to the admin login form"
```

---

## Task 14: Account area toast retrofit

**Files:**
- Modify: `components/account/profile-form.tsx`
- Modify: `components/account/password-form.tsx`
- Modify: `components/account/cancel-order-button.tsx`
- Modify: `components/account/mark-notifications-read-button.tsx`
- Modify: `components/account/order-payment-retry.tsx`

- [ ] **Step 1: Profile form**

Replace the entire contents of `components/account/profile-form.tsx` with:

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

export function ProfileForm({
  defaultName,
  defaultPhone,
}: {
  defaultName: string;
  defaultPhone: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(defaultName);
  const [phone, setPhone] = useState(defaultPhone);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    const res = await fetch("/api/me/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone }),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      showError(data?.error ?? "Could not save your profile");
      return;
    }
    showSuccess("Profile updated");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-md space-y-4 rounded-lg border border-jnl-line p-6">
      <h3 className="font-semibold">Profile</h3>
      <label className="block text-sm">
        Name
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>
      <label className="block text-sm">
        Phone
        <input
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>
      <Button type="submit" disabled={isSaving}>
        {isSaving ? "Saving..." : "Save profile"}
      </Button>
    </form>
  );
}
```

The inline "Saved." text and the `error`/`saved` states are dropped — both are now covered by the toast.

- [ ] **Step 2: Password form**

Replace the entire contents of `components/account/password-form.tsx` with:

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

export function PasswordForm() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    const res = await fetch("/api/auth/password", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setIsSaving(false);
      showError(data?.error ?? "Could not update your password");
      return;
    }
    showSuccess("Password changed — please sign in again");
    // Changing password bumps tokenVersion server-side, which invalidates
    // the current session too -- signing out here keeps the client in sync
    // with that, matching legacy's "please sign in again" flow exactly.
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-8 max-w-md space-y-4 rounded-lg border border-jnl-line p-6"
    >
      <h3 className="font-semibold">Change password</h3>
      <label className="block text-sm">
        Current password
        <input
          type="password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>
      <label className="block text-sm">
        New password (8+ characters)
        <input
          type="password"
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>
      <Button type="submit" disabled={isSaving}>
        {isSaving ? "Updating..." : "Update password"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 3: Cancel-order button**

Replace the entire contents of `components/account/cancel-order-button.tsx` with:

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

export function CancelOrderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [isCancelling, setIsCancelling] = useState(false);

  async function handleCancel() {
    setIsCancelling(true);
    const res = await fetch(`/api/checkout/${orderId}/cancel`, { method: "POST" });
    const data = await res.json().catch(() => null);
    setIsCancelling(false);
    if (!res.ok) {
      showError(data?.error ?? "Could not cancel this order");
      return;
    }
    showSuccess("Order cancelled");
    router.refresh();
  }

  return (
    <Button type="button" variant="outline" disabled={isCancelling} onClick={handleCancel}>
      {isCancelling ? "Cancelling..." : "Cancel order"}
    </Button>
  );
}
```

- [ ] **Step 4: Mark-notifications-read button (also adds missing error handling)**

Replace the entire contents of `components/account/mark-notifications-read-button.tsx` with:

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

export function MarkNotificationsReadButton() {
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);

  async function handleClick() {
    setIsSaving(true);
    const res = await fetch("/api/me/notifications/read", { method: "POST" });
    setIsSaving(false);
    if (!res.ok) {
      showError("Could not mark notifications as read");
      return;
    }
    showSuccess("Marked as read");
    router.refresh();
  }

  return (
    <Button type="button" variant="outline" size="sm" disabled={isSaving} onClick={handleClick}>
      {isSaving ? "Marking..." : "Mark all as read"}
    </Button>
  );
}
```

This button previously ignored the response entirely (no `res.ok` check) — it now reports failure instead of silently refreshing as if it worked.

- [ ] **Step 5: Order-payment-retry (toast is additive — the inline error UI stays, it drives the "Try again" action)**

Replace the entire contents of `components/account/order-payment-retry.tsx` with:

```tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { SandboxPaymentPanel } from "@/components/checkout/sandbox-payment-panel";
import { StripePaymentPanel } from "@/components/checkout/stripe-payment-panel";
import { showError } from "@/lib/toast";

type RetryState = {
  mode: "sandbox" | "stripe";
  paymentIntentId: string;
  clientSecret: string;
  publishableKey: string;
};

export function OrderPaymentRetry({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [retry, setRetry] = useState<RetryState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startRetry = useCallback(async () => {
    setError(null);
    setRetry(null);
    const res = await fetch(`/api/checkout/${orderId}/retry`, { method: "POST" });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const message = data?.error ?? "Payment is unavailable right now";
      showError(message);
      setError(message);
      return;
    }
    setRetry({
      mode: data.mode,
      paymentIntentId: data.paymentIntentId,
      clientSecret: data.clientSecret,
      publishableKey: data.publishableKey ?? "",
    });
  }, [orderId]);

  useEffect(() => {
    // Fetches a fresh PaymentIntent from the server as soon as this panel
    // mounts -- there's nothing to derive locally, this is synchronizing
    // with an external system (the payment provider).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    startRetry();
  }, [startRetry]);

  async function handleConfirmed(status: string) {
    if (status === "succeeded") {
      await fetch(`/api/checkout/${orderId}/sync`, { method: "POST" });
      router.refresh();
      return;
    }
    if (status === "canceled") {
      setError("This payment was cancelled.");
      setRetry(null);
      return;
    }
    // requires_action / requires_payment_method -- stay on this panel; it
    // already surfaces its own inline error for a decline.
  }

  if (error) {
    return (
      <div>
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
        <button type="button" onClick={startRetry} className="mt-2 text-sm font-medium text-jnl-accent">
          Try again
        </button>
      </div>
    );
  }
  if (!retry) {
    return <p className="text-sm text-jnl-muted">Preparing payment...</p>;
  }

  return retry.mode === "sandbox" ? (
    <SandboxPaymentPanel paymentIntentId={retry.paymentIntentId} onConfirmed={handleConfirmed} />
  ) : (
    <StripePaymentPanel
      publishableKey={retry.publishableKey}
      clientSecret={retry.clientSecret}
      onConfirmed={handleConfirmed}
    />
  );
}
```

Only `startRetry`'s failure branch changes (adds `showError(message)` alongside the existing `setError(message)`) — the `error`-driven "Try again" UI is untouched since it's a functional recovery path, not a redundant message.

- [ ] **Step 6: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 7: Manually verify**

Run: `npm run dev`, signed in: edit your profile and save (toast "Profile updated"); change your password with a wrong current password (error toast, stays on page) then with the correct one (toast, signs you out to `/login`); place an order and cancel it from `/account` (toast "Order cancelled"); trigger a notification and click "Mark all as read" (toast "Marked as read"); on an order with `paymentStatus: failed`, confirm the retry panel's existing inline "Try again" UI still works and a toast also appears on a forced failure.

- [ ] **Step 8: Commit**

```bash
git add components/account/profile-form.tsx components/account/password-form.tsx components/account/cancel-order-button.tsx components/account/mark-notifications-read-button.tsx components/account/order-payment-retry.tsx
git commit -m "feat: add toast feedback across the account area"
```

---

## Task 15: Checkout toast retrofit

**Files:**
- Modify: `app/(root)/(subroot)/checkout/page.tsx`
- Modify: `components/checkout/sandbox-payment-panel.tsx`

- [ ] **Step 1: Checkout page**

Replace the entire contents of `app/(root)/(subroot)/checkout/page.tsx` with:

```tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useCartStore } from "@/stores/cart";
import { AddressForm, type AddressFormValues } from "@/components/checkout/address-form";
import { CheckoutSummary } from "@/components/checkout/checkout-summary";
import { SandboxPaymentPanel } from "@/components/checkout/sandbox-payment-panel";
import { StripePaymentPanel } from "@/components/checkout/stripe-payment-panel";
import { PaymentMethodChoice, type PaymentMethodValue } from "@/components/checkout/payment-method-choice";
import { showError } from "@/lib/toast";

type QuoteState = {
  subtotalCents: number;
  shippingCents: number;
  shippingLabel: string;
  taxCents: number;
  taxLabel: string;
  totalCents: number;
  addressReady: boolean;
  error: string;
};

const EMPTY_QUOTE: QuoteState = {
  subtotalCents: 0,
  shippingCents: 0,
  shippingLabel: "",
  taxCents: 0,
  taxLabel: "",
  totalCents: 0,
  addressReady: false,
  error: "",
};

type OrderState = {
  id: string;
  mode: "sandbox" | "stripe" | "pay_later";
  paymentIntentId: string;
  clientSecret: string;
  publishableKey: string;
};

export default function CheckoutPage() {
  const router = useRouter();
  const items = useCartStore((state) => state.items);
  const [address, setAddress] = useState<AddressFormValues>({
    name: "",
    email: "",
    phone: "",
    street: "",
    city: "",
    province: "",
    postalCode: "",
  });
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodValue>("card");
  const [quoteState, setQuoteState] = useState<QuoteState>(EMPTY_QUOTE);
  const [order, setOrder] = useState<OrderState | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const refreshQuote = useCallback(async (values: AddressFormValues) => {
    if (items.length === 0) return;
    const res = await fetch("/api/checkout/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items, postalCode: values.postalCode, province: values.province }),
    });
    const data = await res.json();
    setQuoteState(data);
  }, [items]);

  useEffect(() => {
    // Re-fetches the live shipping/tax quote from the server whenever the
    // address changes -- synchronizing with an external system (the API),
    // not deriving state that could be computed locally.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshQuote(address);
  }, [address, refreshQuote]);

  async function handlePlaceOrder() {
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({
        items,
        postalCode: address.postalCode,
        province: address.province,
        method: "standard",
        paymentMethod,
        contact: { name: address.name, email: address.email, phone: address.phone },
        address: { street: address.street, city: address.city },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error ?? "Something went wrong");
      return;
    }

    if (data.mode === "pay_later") {
      useCartStore.getState().clear();
      router.push(`/account/orders/${data.order.id}`);
      return;
    }

    setOrder({
      id: data.order.id,
      mode: data.mode,
      paymentIntentId: data.paymentIntentId,
      clientSecret: data.clientSecret,
      publishableKey: data.publishableKey ?? "",
    });
  }

  async function handleConfirmed(status: string) {
    if (!order) return;

    if (status === "succeeded") {
      // The client's "succeeded" result is never trusted on its own -- sync
      // re-retrieves the PaymentIntent server-side and only then flips the
      // order to paid. The order page always re-fetches fresh server truth
      // regardless, so navigation happens either way.
      const res = await fetch(`/api/checkout/${order.id}/sync`, { method: "POST" });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.order?.paymentStatus === "paid") {
        useCartStore.getState().clear();
      }
      router.push(`/account/orders/${order.id}`);
      return;
    }

    if (status === "requires_action") {
      showError("Your bank needs a moment to confirm this payment. Check the order page shortly.");
      return;
    }

    if (status === "canceled") {
      showError("This payment was cancelled. Start again when you're ready.");
      setOrder(null);
      setIdempotencyKey(crypto.randomUUID());
      return;
    }

    // requires_payment_method -- the card was declined. The order and its
    // PaymentIntent are still alive, so leave the panel up for a retry.
    showError("Your card was declined. Please try again.");
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-lg font-semibold">Your cart is empty</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="mb-6 text-2xl font-semibold">Checkout</h1>
      <div className="grid gap-8 lg:grid-cols-[1.6fr_0.9fr]">
        <div className="space-y-6">
          <AddressForm defaultValues={address} onChange={setAddress} />
          {!order && <PaymentMethodChoice value={paymentMethod} onChange={setPaymentMethod} />}
          {order?.mode === "sandbox" && (
            <SandboxPaymentPanel paymentIntentId={order.paymentIntentId} onConfirmed={handleConfirmed} />
          )}
          {order?.mode === "stripe" && (
            <StripePaymentPanel
              publishableKey={order.publishableKey}
              clientSecret={order.clientSecret}
              onConfirmed={handleConfirmed}
            />
          )}
        </div>
        <div className="space-y-4">
          <CheckoutSummary {...quoteState} />
          {!order && (
            <button
              type="button"
              onClick={handlePlaceOrder}
              className="w-full rounded-md bg-jnl-accent px-5 py-2.5 font-medium text-white"
            >
              {paymentMethod === "bank" ? "Place order" : "Continue to payment"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
```

The `checkoutError` state and its render block are removed entirely — every call site that used to set it now calls `showError(...)` directly.

- [ ] **Step 2: Sandbox payment panel**

Replace the entire contents of `components/checkout/sandbox-payment-panel.tsx` with:

```tsx
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { showError } from "@/lib/toast";

export function SandboxPaymentPanel({
  paymentIntentId,
  onConfirmed,
}: {
  paymentIntentId: string;
  onConfirmed: (status: string) => void;
}) {
  const [outcome, setOutcome] = useState<"succeed" | "fail" | "auth" | "cancel">("succeed");
  const [isConfirming, setIsConfirming] = useState(false);

  async function handleConfirm() {
    setIsConfirming(true);
    const res = await fetch("/api/payments/sandbox/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentIntentId, outcome }),
    });
    const data = await res.json();
    setIsConfirming(false);
    if (!res.ok) {
      showError(data.error ?? "Something went wrong");
      return;
    }
    onConfirmed(data.status);
  }

  return (
    <div className="rounded-lg border border-jnl-line p-6">
      <p className="font-semibold">🧪 Test payment environment</p>
      <p className="mt-1 text-sm text-jnl-muted">
        This store is in test mode. No real card details are accepted and no money moves.
      </p>
      <label className="mt-4 block text-sm">
        Test result
        <select
          value={outcome}
          onChange={(event) => setOutcome(event.target.value as typeof outcome)}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        >
          <option value="succeed">Successful payment</option>
          <option value="fail">Declined card</option>
          <option value="auth">Requires authentication (3-D Secure)</option>
        </select>
      </label>
      <Button type="button" className="mt-4 w-full" disabled={isConfirming} onClick={handleConfirm}>
        {isConfirming ? "Processing..." : "Pay (sandbox)"}
      </Button>
    </div>
  );
}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors, and no leftover references to `checkoutError`/`setCheckoutError`.

- [ ] **Step 4: Manually verify**

Run: `npm run dev`. Add an item to the cart, go to `/checkout`, submit with an unserviceable postal code — confirm an error toast (no inline duplicate). Complete a sandbox checkout choosing "Declined card" — confirm a decline toast and the payment panel stays up for retry. Choose "Successful payment" — confirm it navigates to the order page.

- [ ] **Step 5: Commit**

```bash
git add "app/(root)/(subroot)/checkout/page.tsx" components/checkout/sandbox-payment-panel.tsx
git commit -m "feat: add toast feedback to checkout and the sandbox payment panel"
```

---

## Task 16: Admin product toast retrofit

**Files:**
- Modify: `components/admin/product-form.tsx`
- Modify: `app/admin/products/page.tsx`

- [ ] **Step 1: Product form**

Replace the entire contents of `components/admin/product-form.tsx` with:

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { PRODUCT_ICONS } from "@/lib/validations/admin-products";
import { showError, showSuccess } from "@/lib/toast";

export type AdminProduct = {
  id: string;
  sku: string;
  name: string;
  category: string;
  priceCents: number;
  icon: string;
  description: string;
  stock: number;
  weightKg: number;
  active: boolean;
  image: string;
};

const MAX_DIMENSION = 800;

function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function ProductForm({
  product,
  onSaved,
  onCancel,
}: {
  product: AdminProduct | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const [sku, setSku] = useState(product?.sku ?? "");
  const [name, setName] = useState(product?.name ?? "");
  const [category, setCategory] = useState(product?.category ?? "");
  const [priceCents, setPriceCents] = useState(product ? product.priceCents / 100 : 0);
  const [icon, setIcon] = useState(product?.icon ?? "package");
  const [description, setDescription] = useState(product?.description ?? "");
  const [stock, setStock] = useState(product?.stock ?? 0);
  const [weightKg, setWeightKg] = useState(product?.weightKg ?? 1);
  const [active, setActive] = useState(product?.active ?? true);
  const [image, setImage] = useState(product?.image ?? "");
  const [isSaving, setIsSaving] = useState(false);

  async function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const dataUrl = await resizeImageToDataUrl(file);
    if (dataUrl.length > 2_000_000) {
      showError("Image is too large even after resizing. Try a smaller source image.");
      return;
    }
    setImage(dataUrl);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);

    const payload = {
      sku,
      name,
      category,
      priceCents: Math.round(priceCents * 100),
      icon,
      description,
      stock,
      weightKg,
      active,
      image,
    };

    const res = await fetch(product ? `/api/admin/products/${product.id}` : "/api/admin/products", {
      method: product ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      showError(data?.error ?? "Could not save this product");
      return;
    }
    showSuccess("Product saved");
    router.refresh();
    onSaved();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-jnl-line p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          SKU
          <input
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            required
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Category
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="General"
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Price ($)
          <input
            type="number"
            min={0}
            step="0.01"
            value={priceCents}
            onChange={(e) => setPriceCents(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Stock
          <input
            type="number"
            min={0}
            value={stock}
            onChange={(e) => setStock(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Weight (kg)
          <input
            type="number"
            min={0}
            step="0.1"
            value={weightKg}
            onChange={(e) => setWeightKg(Number(e.target.value))}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Icon
          <select
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          >
            {PRODUCT_ICONS.map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Active (visible in the shop)
        </label>
      </div>
      <label className="block text-sm">
        Description
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={3}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>
      <label className="block text-sm">
        Image
        <input type="file" accept="image/*" onChange={handleImageChange} className="mt-1 block" />
      </label>
      {image && (
        <Image
          src={image}
          alt="Preview"
          width={96}
          height={96}
          className="h-24 w-24 rounded-md object-cover"
        />
      )}
      <div className="flex gap-3">
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Saving..." : "Save product"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
```

(The image-upload mechanics here are replaced wholesale by the Cloudinary spec's plan — this task only touches the two existing error/success messages.)

- [ ] **Step 2: Admin products page (the delete action currently has zero feedback)**

Replace the entire contents of `app/admin/products/page.tsx` with:

```tsx
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ProductForm, type AdminProduct } from "@/components/admin/product-form";
import { showError, showSuccess } from "@/lib/toast";

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [showForm, setShowForm] = useState(false);

  async function load() {
    const res = await fetch("/api/admin/products");
    const data = await res.json();
    setProducts(data.products ?? []);
  }

  useEffect(() => {
    // Fetches the product list from the server on mount -- there's nothing
    // to derive locally, this is synchronizing with an external system.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  async function handleDelete(id: string) {
    const res = await fetch(`/api/admin/products/${id}`, { method: "DELETE" });
    if (!res.ok) {
      showError("Could not delete this product");
      return;
    }
    showSuccess("Product deleted");
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between">
        <h2 className="text-lg font-semibold">Products</h2>
        <Button
          type="button"
          onClick={() => {
            setEditing(null);
            setShowForm(true);
          }}
        >
          New product
        </Button>
      </div>

      {showForm && (
        <ProductForm
          product={editing}
          onSaved={() => {
            setShowForm(false);
            load();
          }}
          onCancel={() => setShowForm(false)}
        />
      )}

      <div className="overflow-x-auto rounded-lg border border-jnl-line">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-jnl-line text-left text-jnl-muted">
              <th className="p-3">Name</th>
              <th className="p-3">SKU</th>
              <th className="p-3">Price</th>
              <th className="p-3">Stock</th>
              <th className="p-3">Active</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-b border-jnl-line last:border-0">
                <td className="p-3">{p.name}</td>
                <td className="p-3 font-mono">{p.sku}</td>
                <td className="p-3">${(p.priceCents / 100).toFixed(2)}</td>
                <td className="p-3">{p.stock}</td>
                <td className="p-3">{p.active ? "Yes" : "No"}</td>
                <td className="p-3">
                  <button
                    type="button"
                    className="mr-3 text-jnl-accent"
                    onClick={() => {
                      setEditing(p);
                      setShowForm(true);
                    }}
                  >
                    Edit
                  </button>
                  <button type="button" className="text-destructive" onClick={() => handleDelete(p.id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Manually verify**

Run: `npm run dev`, sign in as staff, go to `/admin/products`. Save a product (toast "Product saved"). Delete a product (toast "Product deleted" — previously this gave no feedback at all and just silently refreshed the list).

- [ ] **Step 5: Commit**

```bash
git add components/admin/product-form.tsx app/admin/products/page.tsx
git commit -m "feat: add toast feedback to admin product save/delete"
```

---

## Task 17: Admin orders/invoices/quotes toast retrofit

**Files:**
- Modify: `components/admin/invoice-form.tsx`
- Modify: `components/admin/fulfillment-form.tsx`
- Modify: `components/admin/tracking-form.tsx`
- Modify: `components/admin/quote-status-select.tsx`

- [ ] **Step 1: Invoice form**

Replace the entire contents of `components/admin/invoice-form.tsx` with:

```tsx
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

type Customer = { id: string; name: string; email: string };
type LineItem = { description: string; qty: number; unitCents: number };

export function InvoiceForm({ onCreated, onCancel }: { onCreated: () => void; onCancel: () => void }) {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [userId, setUserId] = useState("");
  const [items, setItems] = useState<LineItem[]>([{ description: "", qty: 1, unitCents: 0 }]);
  const [taxProvince, setTaxProvince] = useState("");
  const [shippingCents, setShippingCents] = useState(0);
  const [paymentStatus, setPaymentStatus] = useState<"unpaid" | "paid">("unpaid");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/customers/options")
      .then((res) => res.json())
      .then((data) => setCustomers(data.customers ?? []));
  }, []);

  function updateItem(index: number, patch: Partial<LineItem>) {
    setItems((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    const res = await fetch("/api/admin/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, items, taxProvince, shippingCents, paymentStatus, notes }),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      showError(data?.error ?? "Could not create the invoice");
      return;
    }
    showSuccess("Invoice created");
    router.refresh();
    onCreated();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-jnl-line p-6">
      <label className="block text-sm">
        Customer
        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          required
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        >
          <option value="">Select a customer</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.email})
            </option>
          ))}
        </select>
      </label>

      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="grid grid-cols-[1fr_80px_100px] gap-2">
            <input
              placeholder="Description"
              value={item.description}
              onChange={(e) => updateItem(i, { description: e.target.value })}
              className="rounded-md border border-jnl-line px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={1}
              value={item.qty}
              onChange={(e) => updateItem(i, { qty: Number(e.target.value) })}
              className="rounded-md border border-jnl-line px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={0}
              step="0.01"
              placeholder="Unit $"
              value={item.unitCents / 100}
              onChange={(e) => updateItem(i, { unitCents: Math.round(Number(e.target.value) * 100) })}
              className="rounded-md border border-jnl-line px-3 py-2 text-sm"
            />
          </div>
        ))}
        <button
          type="button"
          onClick={() => setItems((current) => [...current, { description: "", qty: 1, unitCents: 0 }])}
          className="text-sm font-medium text-jnl-accent"
        >
          + Add line item
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <label className="block text-sm">
          Tax province
          <input
            value={taxProvince}
            onChange={(e) => setTaxProvince(e.target.value.toUpperCase())}
            maxLength={2}
            placeholder="ON"
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Shipping ($)
          <input
            type="number"
            min={0}
            step="0.01"
            value={shippingCents / 100}
            onChange={(e) => setShippingCents(Math.round(Number(e.target.value) * 100))}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
      </div>

      <label className="block text-sm">
        Payment status
        <select
          value={paymentStatus}
          onChange={(e) => setPaymentStatus(e.target.value as "unpaid" | "paid")}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        >
          <option value="unpaid">Unpaid</option>
          <option value="paid">Paid (manual marker, not a real payment)</option>
        </select>
      </label>

      <label className="block text-sm">
        Notes
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={800}
          rows={3}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>

      <div className="flex gap-3">
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Creating..." : "Create invoice"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
```

- [ ] **Step 2: Fulfillment form**

Replace the entire contents of `components/admin/fulfillment-form.tsx` with:

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

const STATUSES = ["unfulfilled", "processing", "shipped", "out_for_delivery", "delivered", "cancelled"];

export function FulfillmentForm({
  orderId,
  currentStatus,
}: {
  orderId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [to, setTo] = useState(currentStatus);
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [note, setNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    const res = await fetch(`/api/admin/orders/${orderId}/fulfillment`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fulfillmentStatus: to, carrier, trackingNumber, trackingUrl, note }),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      showError(data?.error ?? "Could not update fulfillment");
      return;
    }
    showSuccess("Fulfillment updated");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-jnl-line p-4">
      <h3 className="font-semibold">Update fulfillment</h3>
      <select
        value={to}
        onChange={(e) => setTo(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm capitalize"
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s.replace(/_/g, " ")}
          </option>
        ))}
      </select>
      <div className="grid grid-cols-2 gap-2">
        <input
          placeholder="Carrier"
          value={carrier}
          onChange={(e) => setCarrier(e.target.value)}
          className="rounded-md border border-jnl-line px-3 py-2 text-sm"
        />
        <input
          placeholder="Tracking number"
          value={trackingNumber}
          onChange={(e) => setTrackingNumber(e.target.value)}
          className="rounded-md border border-jnl-line px-3 py-2 text-sm"
        />
      </div>
      <input
        placeholder="Tracking URL (https://...)"
        value={trackingUrl}
        onChange={(e) => setTrackingUrl(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <input
        placeholder="Note (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <Button type="submit" disabled={isSaving} size="sm">
        {isSaving ? "Saving..." : "Update"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 3: Tracking form**

Replace the entire contents of `components/admin/tracking-form.tsx` with:

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

export function TrackingForm({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    const res = await fetch(`/api/admin/orders/${orderId}/tracking`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, description, location }),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      showError(data?.error ?? "Could not add this tracking event");
      return;
    }
    showSuccess("Tracking event added");
    setDescription("");
    setLocation("");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-jnl-line p-4">
      <h3 className="font-semibold">Add tracking event</h3>
      <input
        placeholder="Status (e.g. in_transit)"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <input
        placeholder="Description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <input
        placeholder="Location (optional)"
        value={location}
        onChange={(e) => setLocation(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <Button type="submit" disabled={isSaving} size="sm">
        {isSaving ? "Adding..." : "Add event"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 4: Quote status select**

Replace the entire contents of `components/admin/quote-status-select.tsx` with:

```tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { showError, showSuccess } from "@/lib/toast";

const STATUSES = ["new", "contacted", "won", "closed"] as const;

export function QuoteStatusSelect({ quoteId, status }: { quoteId: string; status: string }) {
  const router = useRouter();
  const [value, setValue] = useState(status);

  async function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value;
    setValue(next);
    const res = await fetch(`/api/admin/quotes/${quoteId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (!res.ok) {
      setValue(status);
      showError("Could not update status");
      return;
    }
    showSuccess("Quote status updated");
    router.refresh();
  }

  return (
    <select
      value={value}
      onChange={handleChange}
      className="rounded-md border border-jnl-line px-2 py-1 text-sm capitalize"
    >
      {STATUSES.map((s) => (
        <option key={s} value={s}>
          {s}
        </option>
      ))}
    </select>
  );
}
```

- [ ] **Step 5: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Manually verify**

Run: `npm run dev`, as staff: create an invoice from `/admin/invoices` (toast "Invoice created"); update an order's fulfillment status and tracking from `/admin/orders/[id]` (toasts "Fulfillment updated" / "Tracking event added"); change a quote's status from `/admin/quotes` (toast "Quote status updated").

- [ ] **Step 7: Commit**

```bash
git add components/admin/invoice-form.tsx components/admin/fulfillment-form.tsx components/admin/tracking-form.tsx components/admin/quote-status-select.tsx
git commit -m "feat: add toast feedback to admin invoice/fulfillment/tracking/quote actions"
```

---

## Task 18: Marketing forms toast retrofit

**Files:**
- Modify: `components/marketing/message-form.tsx`
- Modify: `components/marketing/quote-form.tsx`

- [ ] **Step 1: Message form**

Replace the entire contents of `components/marketing/message-form.tsx` with:

```tsx
"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { messageSchema } from "@/lib/validations/contact";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

type FormValues = z.infer<typeof messageSchema>;

export function MessageForm() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<z.input<typeof messageSchema>, unknown, FormValues>({
    resolver: zodResolver(messageSchema),
  });

  async function onSubmit(values: FormValues) {
    const res = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error ?? "Something went wrong");
      return;
    }
    showSuccess("Message sent. Thank you!");
    reset();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <h3 className="font-semibold">Send a message</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <input
          placeholder="Name"
          {...register("name")}
          className="rounded-md border border-jnl-line px-3 py-2"
        />
        <input
          type="email"
          placeholder="Your email"
          {...register("email")}
          className="rounded-md border border-jnl-line px-3 py-2"
        />
      </div>
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        {...register("honeypot")}
        className="hidden"
      />
      <textarea
        rows={3}
        placeholder="How can we help?"
        {...register("body")}
        className="w-full rounded-md border border-jnl-line px-3 py-2"
      />
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Sending..." : "Send message"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 2: Quote form**

Replace the entire contents of `components/marketing/quote-form.tsx` with:

```tsx
"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { quoteSchema } from "@/lib/validations/contact";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

type FormValues = z.infer<typeof quoteSchema>;

const SERVICES = [
  "Design & Consulting",
  "Installation & Commissioning",
  "Project Management",
  "Maintenance",
  "Other",
];

const TIMELINES = ["As soon as possible", "Within 1 month", "1–3 months", "3–6 months", "Flexible"];

const PROVINCES: [string, string][] = [
  ["AB", "Alberta"],
  ["BC", "British Columbia"],
  ["MB", "Manitoba"],
  ["NB", "New Brunswick"],
  ["NL", "Newfoundland and Labrador"],
  ["NS", "Nova Scotia"],
  ["NT", "Northwest Territories"],
  ["NU", "Nunavut"],
  ["ON", "Ontario"],
  ["PE", "Prince Edward Island"],
  ["QC", "Quebec"],
  ["SK", "Saskatchewan"],
  ["YT", "Yukon"],
];

export function QuoteForm() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<z.input<typeof quoteSchema>, unknown, FormValues>({
    resolver: zodResolver(quoteSchema),
  });

  async function onSubmit(values: FormValues) {
    const res = await fetch("/api/quotes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error ?? "Something went wrong");
      return;
    }
    showSuccess("Quotation request sent");
    reset();
  }

  return (
    <section id="quote" className="mx-auto max-w-3xl px-4 py-16">
      <p className="text-sm font-semibold text-jnl-accent">Request for quotation</p>
      <h2 className="mt-2 text-2xl font-semibold">Tell us about your project</h2>
      <p className="mt-2 text-jnl-muted">
        Send us the scope. We&apos;ll reply with a written quotation covering scope, price and
        lead time.
      </p>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="mt-6 space-y-4 rounded-lg border border-jnl-line p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <input
            placeholder="Full name"
            autoComplete="name"
            {...register("name")}
            className="rounded-md border border-jnl-line px-3 py-2"
          />
          <input
            type="email"
            placeholder="you@company.com"
            autoComplete="email"
            {...register("email")}
            className="rounded-md border border-jnl-line px-3 py-2"
          />
          <input
            type="tel"
            placeholder="+1 416 555 0134"
            autoComplete="tel"
            {...register("phone")}
            className="rounded-md border border-jnl-line px-3 py-2"
          />
          <input
            placeholder="Company (optional)"
            autoComplete="organization"
            {...register("company")}
            className="rounded-md border border-jnl-line px-3 py-2"
          />
          <select
            {...register("service")}
            className="rounded-md border border-jnl-line px-3 py-2"
          >
            {SERVICES.map((service) => (
              <option key={service} value={service}>
                {service}
              </option>
            ))}
          </select>
          <select
            {...register("province")}
            className="rounded-md border border-jnl-line px-3 py-2"
          >
            <option value="">Select province</option>
            {PROVINCES.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
          <select
            {...register("timeline")}
            className="rounded-md border border-jnl-line px-3 py-2 sm:col-span-2"
          >
            {TIMELINES.map((timeline) => (
              <option key={timeline} value={timeline}>
                {timeline}
              </option>
            ))}
          </select>
        </div>
        <input
          type="text"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          {...register("honeypot")}
          className="hidden"
        />
        <textarea
          rows={5}
          required
          placeholder="Scope, location, quantities or equipment, and any site constraints."
          {...register("details")}
          className="w-full rounded-md border border-jnl-line px-3 py-2"
        />
        <p className="text-sm text-jnl-muted">
          🔒 Your details are used only to prepare and send this quotation.
        </p>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Sending..." : "Send a Quotation"}
        </Button>
      </form>
    </section>
  );
}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Manually verify**

Run: `npm run dev`, visit `/contact`, submit the message form (toast "Message sent. Thank you!") and the quote form (toast "Quotation request sent").

- [ ] **Step 5: Commit**

```bash
git add components/marketing/message-form.tsx components/marketing/quote-form.tsx
git commit -m "feat: add toast feedback to the contact message and quote forms"
```

---

## Task 19: Final verification

**Files:** none (verification only)

- [ ] **Step 1: Full type check**

Run: `npx tsc --noEmit`
Expected: zero errors across the whole project.

- [ ] **Step 2: Lint**

Run: `npm run lint`
Expected: zero errors (warnings about pre-existing code are fine; nothing new introduced by this plan's files).

- [ ] **Step 3: Unit tests still pass**

Run: `npm test`
Expected: all existing Vitest suites pass unchanged — this plan touches no server-side logic, DAL functions, or validation schemas.

- [ ] **Step 4: Full manual smoke test**

Run: `npm run dev` and walk through, confirming a toast and/or header state change at each step:
1. Sign up a new account from `/register` → redirected, header shows Account/Sign out.
2. Sign out from the header → toast "Signed out", header reverts to Login/Register.
3. Sign in with a wrong password from `/login` → error toast, no page change.
4. Request a password reset, confirm it, sign in with the new password.
5. On `/account/profile`, update the profile and the password.
6. On `/shop`, add an item, go through `/checkout` with a sandbox decline then a sandbox success.
7. As staff on `/admin`, save a product, delete a product, create an invoice, update an order's fulfillment and tracking, change a quote's status.
8. On `/contact`, submit the message form and the quote form.

- [ ] **Step 5: Commit (only if Step 4 surfaced fixes)**

If manual verification turned up any issue, fix it, then:

```bash
git add -A
git commit -m "fix: address issues found in auth/toast manual verification"
```

If nothing needed fixing, there is nothing to commit for this task.
