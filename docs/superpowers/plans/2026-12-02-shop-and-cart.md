# Shop & Cart Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the product catalog (`/shop`) and cart (`/cart`), ported behaviorally exact from legacy, with the shop's "lean navbar" as a route-scoped layout, a three-tier stock indicator (wiring up the previously-dead `lowStockThreshold` setting per the approved decision), and the Unicons-to-lucide-react icon mapping.

**Architecture:** `/shop` and `/cart` share `app/shop/layout.tsx`, which fetches the signed-in user's server-side cart (if any) and renders it into a Zustand store (`stores/cart.ts`, `persist`-backed for guests) via a one-time client hydrator. All further cart mutations happen in the store; a small client sync component mirrors every change back to the server for signed-in users via `PUT /api/cart`. Guest-cart-to-account merging (deferred from the Auth phase) is wired into the existing login/register forms. No new Prisma schema is needed — `Product`, `Cart`, and `CartItem` are already in the Foundation schema.

**Tech Stack:** Next.js (App Router), Prisma, Zustand (new — first phase needing client state beyond forms), `lucide-react`, `zod` (already installed).

**Reference spec:** `docs/superpowers/specs/2026-12-01-shop-and-cart-design.md`

---

### Task 1: Products DAL

**Files:**
- Create: `lib/dal/products.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { prisma } from "../prisma";

export type ActiveProduct = {
  id: string;
  sku: string;
  name: string;
  category: string;
  priceCents: number;
  icon: string;
  image: string;
  description: string;
  stock: number;
};

export async function getActiveProducts(): Promise<ActiveProduct[]> {
  const products = await prisma.product.findMany({
    where: { active: true },
    orderBy: { createdAt: "asc" },
  });
  return products.map((product) => ({
    id: product.id,
    sku: product.sku,
    name: product.name,
    category: product.category,
    priceCents: product.priceCents,
    icon: product.icon,
    image: product.image,
    description: product.description,
    stock: product.stock,
  }));
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
```

Expected: no output, exit 0.

- [ ] **Step 3: Commit**

```bash
git add lib/dal/products.ts
git commit -m "Add getActiveProducts DAL function"
```

---

### Task 2: Cart DAL

**Files:**
- Create: `lib/dal/cart.ts`
- Test: `lib/dal/cart.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { getCartForUser, replaceCartForUser, mergeCartForUser } from "./cart";

describe("cart DAL", () => {
  let userId: string;
  let activeProductId: string;
  let inactiveProductId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        name: "Cart Test User",
        email: `cart-dal-test-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    userId = user.id;

    const active = await prisma.product.create({
      data: {
        sku: `CART-TEST-ACTIVE-${Date.now()}`,
        name: "Active Test Product",
        category: "Test",
        priceCents: 1000,
        stock: 50,
        active: true,
      },
    });
    activeProductId = active.id;

    const inactive = await prisma.product.create({
      data: {
        sku: `CART-TEST-INACTIVE-${Date.now()}`,
        name: "Inactive Test Product",
        category: "Test",
        priceCents: 500,
        stock: 10,
        active: false,
      },
    });
    inactiveProductId = inactive.id;
  });

  afterAll(async () => {
    await prisma.cartItem.deleteMany({ where: { cart: { userId } } });
    await prisma.cart.deleteMany({ where: { userId } });
    await prisma.product.deleteMany({ where: { id: { in: [activeProductId, inactiveProductId] } } });
    await prisma.user.delete({ where: { id: userId } });
  });

  it("returns an empty array for a user with no cart yet", async () => {
    expect(await getCartForUser(userId)).toEqual([]);
  });

  it("replaces the cart and drops inactive products", async () => {
    const items = await replaceCartForUser(userId, [
      { id: activeProductId, qty: 2 },
      { id: inactiveProductId, qty: 1 },
    ]);
    expect(items).toEqual([{ id: activeProductId, qty: 2 }]);
    expect(await getCartForUser(userId)).toEqual([{ id: activeProductId, qty: 2 }]);
  });

  it("clamps quantity to the 1-99 range", async () => {
    const items = await replaceCartForUser(userId, [{ id: activeProductId, qty: 500 }]);
    expect(items).toEqual([{ id: activeProductId, qty: 99 }]);
  });

  it("drops duplicate ids, keeping the first occurrence", async () => {
    const items = await replaceCartForUser(userId, [
      { id: activeProductId, qty: 3 },
      { id: activeProductId, qty: 7 },
    ]);
    expect(items).toEqual([{ id: activeProductId, qty: 3 }]);
  });

  it("merges guest items by adding quantities, capped at 99", async () => {
    await replaceCartForUser(userId, [{ id: activeProductId, qty: 50 }]);
    const merged = await mergeCartForUser(userId, [{ id: activeProductId, qty: 60 }]);
    expect(merged).toEqual([{ id: activeProductId, qty: 99 }]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `docker compose up -d --wait && npx vitest run lib/dal/cart.test.ts`
Expected: FAIL — `cart.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
import { prisma } from "../prisma";

export type CartLine = { id: string; qty: number };

const MAX_RAW_ITEMS = 100;
const MAX_QTY = 99;

async function cleanCartItems(rawItems: { id: string; qty: number }[]): Promise<CartLine[]> {
  const seen = new Set<string>();
  const candidates: CartLine[] = [];

  for (const item of rawItems.slice(0, MAX_RAW_ITEMS)) {
    const id = String(item.id).slice(0, 40);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const qty = Number.isFinite(item.qty) ? Math.floor(item.qty) : 1;
    candidates.push({ id, qty: Math.min(MAX_QTY, Math.max(1, qty)) });
  }

  if (candidates.length === 0) return [];

  const activeProducts = await prisma.product.findMany({
    where: { id: { in: candidates.map((c) => c.id) }, active: true },
    select: { id: true },
  });
  const activeIds = new Set(activeProducts.map((p) => p.id));

  return candidates.filter((c) => activeIds.has(c.id));
}

export async function getCartForUser(userId: string): Promise<CartLine[]> {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: { items: true },
  });
  if (!cart) return [];
  return cart.items.map((item) => ({ id: item.productId, qty: item.qty }));
}

export async function replaceCartForUser(
  userId: string,
  rawItems: { id: string; qty: number }[]
): Promise<CartLine[]> {
  const items = await cleanCartItems(rawItems);

  await prisma.cart.upsert({
    where: { userId },
    create: {
      userId,
      items: { create: items.map((item) => ({ productId: item.id, qty: item.qty })) },
    },
    update: {
      items: {
        deleteMany: {},
        create: items.map((item) => ({ productId: item.id, qty: item.qty })),
      },
    },
  });

  return items;
}

export async function mergeCartForUser(
  userId: string,
  incomingRawItems: { id: string; qty: number }[]
): Promise<CartLine[]> {
  const existing = await getCartForUser(userId);
  const incoming = await cleanCartItems(incomingRawItems);

  const merged = new Map(existing.map((item) => [item.id, item.qty]));
  for (const item of incoming) {
    merged.set(item.id, Math.min(MAX_QTY, (merged.get(item.id) ?? 0) + item.qty));
  }

  const mergedItems = [...merged.entries()].map(([id, qty]) => ({ id, qty }));
  return replaceCartForUser(userId, mergedItems);
}

export async function clearCartForUser(userId: string): Promise<void> {
  await replaceCartForUser(userId, []);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/dal/cart.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/dal/cart.ts lib/dal/cart.test.ts
git commit -m "Add cart DAL with item cleaning, replace, and merge logic"
```

---

### Task 3: Shop settings DAL

**Files:**
- Modify: `lib/dal/settings.ts`

- [ ] **Step 1: Add `getShopSettings` alongside the existing exports**

Add this to `lib/dal/settings.ts` (do not remove `getSettingsForHeader`, `HeaderSettings`, `getSiteSettings`, or `SiteSettings`):

```typescript
export type ShopCarouselSlide = { img: string; title: string; text: string };

export type ShopSettings = {
  carousel: ShopCarouselSlide[];
  lowStockThreshold: number;
  whatsapp: string;
  shopEmail: string;
  shopPhone: string;
};

export const getShopSettings = cache(async (): Promise<ShopSettings> => {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  return {
    carousel: (settings?.carousel as ShopCarouselSlide[] | null) ?? [],
    lowStockThreshold: settings?.lowStockThreshold ?? 5,
    whatsapp: settings?.whatsapp ?? "",
    shopEmail: settings?.shopEmail ?? "",
    shopPhone: settings?.shopPhone ?? "",
  };
});
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
```

Expected: no output, exit 0.

- [ ] **Step 3: Commit**

```bash
git add lib/dal/settings.ts
git commit -m "Add getShopSettings DAL function"
```

---

### Task 4: Cache the auth DAL's per-request lookups

**Files:**
- Modify: `lib/dal/auth.ts`

- [ ] **Step 1: Wrap `getCurrentUser` and `getCurrentStaff` in React's `cache()`**

The shop layout and the shop header both need to know the current user independently within the same request — wrap both lookup functions so repeated calls within one request share a single DB round trip (the same pattern already used for `getSettingsForHeader`/`getSiteSettings`/`getShopSettings`).

Open `lib/dal/auth.ts`. Add `import { cache } from "react";` to the top of the file (alongside the existing imports). Change:

```typescript
export async function getCurrentUser(): Promise<CurrentUser | null> {
```

to:

```typescript
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
```

(and change its closing `}` to `});` at the end of the function). Do the same for `getCurrentStaff`:

```typescript
export const getCurrentStaff = cache(async (): Promise<CurrentStaff | null> => {
```

Leave `requireCustomer`, `requireStaff`, `isCustomerSessionValid`, `isStaffSessionValid`, and `AuthError` exactly as they are — they call the now-cached functions internally, so they benefit automatically.

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npx vitest run lib/dal/auth.test.ts
```

Expected: both succeed — `tsc` with no output, the existing auth DAL tests (6 tests) still passing (confirms the `cache()` wrapping didn't change the functions' behavior, only their per-request memoization).

- [ ] **Step 3: Commit**

```bash
git add lib/dal/auth.ts
git commit -m "Cache getCurrentUser/getCurrentStaff per-request"
```

---

### Task 5: Cart item validation schema

**Files:**
- Create: `lib/validations/cart.ts`
- Test: `lib/validations/cart.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it } from "vitest";
import { cartItemsSchema } from "./cart";

describe("cartItemsSchema", () => {
  it("accepts a well-formed items array", () => {
    const result = cartItemsSchema.safeParse({ items: [{ id: "p1", qty: 2 }] });
    expect(result.success).toBe(true);
  });

  it("accepts an empty items array", () => {
    const result = cartItemsSchema.safeParse({ items: [] });
    expect(result.success).toBe(true);
  });

  it("coerces a numeric-string qty", () => {
    const result = cartItemsSchema.safeParse({ items: [{ id: "p1", qty: "3" }] });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items[0].qty).toBe(3);
    }
  });

  it("rejects a missing items field", () => {
    const result = cartItemsSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("rejects a non-array items field", () => {
    const result = cartItemsSchema.safeParse({ items: "not-an-array" });
    expect(result.success).toBe(false);
  });
});
```

(This schema deliberately validates only the basic *shape* of the request — real business-rule sanitization, like legacy's own layered approach, happens in `lib/dal/cart.ts`'s `cleanCartItems`, tested in Task 2: slicing to 100 items, dropping duplicates/inactive products, and clamping quantity to 1-99.)

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/validations/cart.test.ts`
Expected: FAIL — `cart.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
import { z } from "zod";

export const cartItemsSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      qty: z.coerce.number(),
    })
  ),
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/validations/cart.test.ts`
Expected: PASS, 5 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/validations/cart.ts lib/validations/cart.test.ts
git commit -m "Add cart items request-shape validation schema"
```

---

### Task 6: Zustand cart store

**Files:**
- Create: `stores/cart.ts`
- Test: `stores/cart.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it, beforeEach } from "vitest";
import { useCartStore, selectCartQty } from "./cart";

describe("useCartStore", () => {
  beforeEach(() => {
    useCartStore.setState({ items: [] });
  });

  it("adds a new product as qty 1", () => {
    useCartStore.getState().add("p1", 10);
    expect(useCartStore.getState().items).toEqual([{ id: "p1", qty: 1 }]);
  });

  it("increments an existing line on repeated add", () => {
    useCartStore.getState().add("p1", 10);
    useCartStore.getState().add("p1", 10);
    expect(useCartStore.getState().items).toEqual([{ id: "p1", qty: 2 }]);
  });

  it("caps add at the provided max quantity", () => {
    useCartStore.setState({ items: [{ id: "p1", qty: 10 }] });
    useCartStore.getState().add("p1", 10);
    expect(useCartStore.getState().items).toEqual([{ id: "p1", qty: 10 }]);
  });

  it("clamps setQty to [1, maxQty]", () => {
    useCartStore.setState({ items: [{ id: "p1", qty: 5 }] });
    useCartStore.getState().setQty("p1", 0, 10);
    expect(useCartStore.getState().items).toEqual([{ id: "p1", qty: 1 }]);
    useCartStore.getState().setQty("p1", 999, 10);
    expect(useCartStore.getState().items).toEqual([{ id: "p1", qty: 10 }]);
  });

  it("removes a line", () => {
    useCartStore.setState({ items: [{ id: "p1", qty: 1 }, { id: "p2", qty: 1 }] });
    useCartStore.getState().remove("p1");
    expect(useCartStore.getState().items).toEqual([{ id: "p2", qty: 1 }]);
  });

  it("clears all lines", () => {
    useCartStore.setState({ items: [{ id: "p1", qty: 1 }] });
    useCartStore.getState().clear();
    expect(useCartStore.getState().items).toEqual([]);
  });

  it("selectCartQty sums quantities across lines", () => {
    useCartStore.setState({ items: [{ id: "p1", qty: 2 }, { id: "p2", qty: 3 }] });
    expect(selectCartQty(useCartStore.getState())).toBe(5);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm install zustand && npx vitest run stores/cart.test.ts`
Expected: FAIL — `stores/cart.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type CartLine = { id: string; qty: number };

type CartState = {
  items: CartLine[];
  setItems: (items: CartLine[]) => void;
  add: (productId: string, maxQty: number) => void;
  setQty: (productId: string, qty: number, maxQty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
};

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      setItems: (items) => set({ items }),
      add: (productId, maxQty) => {
        const items = get().items;
        const existing = items.find((item) => item.id === productId);
        if (existing) {
          set({
            items: items.map((item) =>
              item.id === productId ? { ...item, qty: Math.min(maxQty, item.qty + 1) } : item
            ),
          });
        } else {
          set({ items: [...items, { id: productId, qty: 1 }] });
        }
      },
      setQty: (productId, qty, maxQty) => {
        const clamped = Math.max(1, Math.min(maxQty, qty));
        set({
          items: get().items.map((item) =>
            item.id === productId ? { ...item, qty: clamped } : item
          ),
        });
      },
      remove: (productId) => {
        set({ items: get().items.filter((item) => item.id !== productId) });
      },
      clear: () => set({ items: [] }),
    }),
    { name: "jnl-cart" }
  )
);

export const selectCartQty = (state: CartState): number =>
  state.items.reduce((sum, item) => sum + item.qty, 0);
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run stores/cart.test.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json stores/cart.ts stores/cart.test.ts
git commit -m "Add Zustand cart store"
```

---

### Task 7: Cart API routes

**Files:**
- Create: `app/api/cart/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { getCartForUser, replaceCartForUser, clearCartForUser } from "@/lib/dal/cart";
import { cartItemsSchema } from "@/lib/validations/cart";

export async function GET() {
  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  const items = await getCartForUser(user.id);
  return NextResponse.json({ items });
}

export async function PUT(request: NextRequest) {
  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  const body = await request.json().catch(() => null);
  const parsed = cartItemsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cart items" }, { status: 400 });
  }
  const items = await replaceCartForUser(user.id, parsed.data.items);
  return NextResponse.json({ items });
}

export async function DELETE() {
  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  await clearCartForUser(user.id);
  return NextResponse.json({ items: [] });
}
```

- [ ] **Step 2: Verify**

```bash
docker compose up -d --wait
npm run dev &
sleep 2
curl -s http://localhost:3000/api/cart -i | head -3
kill %1
```

Expected: `401 {"error":"Please sign in"}` with no session cookie — confirms the route is correctly gated. (Full authenticated-flow testing happens in Task 23's end-to-end check, once a real session cookie is available.)

- [ ] **Step 3: Commit**

```bash
git add app/api/cart/route.ts
git commit -m "Add GET/PUT/DELETE /api/cart"
```

---

### Task 8: Cart merge API route

**Files:**
- Create: `app/api/cart/merge/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { requireCustomer, AuthError } from "@/lib/dal/auth";
import { mergeCartForUser } from "@/lib/dal/cart";
import { cartItemsSchema } from "@/lib/validations/cart";

export async function POST(request: NextRequest) {
  let user;
  try {
    user = await requireCustomer();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }
  const body = await request.json().catch(() => null);
  const parsed = cartItemsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cart items" }, { status: 400 });
  }
  const items = await mergeCartForUser(user.id, parsed.data.items);
  return NextResponse.json({ items });
}
```

- [ ] **Step 2: Verify**

```bash
npm run dev &
sleep 2
curl -s -X POST http://localhost:3000/api/cart/merge -H "Content-Type: application/json" -d '{"items":[]}' -i | head -3
kill %1
```

Expected: `401 {"error":"Please sign in"}` with no session cookie.

- [ ] **Step 3: Commit**

```bash
git add app/api/cart/merge/route.ts
git commit -m "Add POST /api/cart/merge"
```

---

### Task 9: Guest-cart-to-account merge on login/register

**Files:**
- Create: `lib/cart-merge.ts`
- Modify: `components/auth/login-form.tsx`
- Modify: `components/auth/register-form.tsx`

- [ ] **Step 1: Write `lib/cart-merge.ts`**

```typescript
import { useCartStore } from "@/stores/cart";

export async function mergeGuestCartAfterAuth(): Promise<void> {
  const items = useCartStore.getState().items;
  if (items.length === 0) return;
  try {
    const res = await fetch("/api/cart/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    if (res.ok) {
      const data = await res.json();
      useCartStore.getState().setItems(data.items);
    }
  } catch {
    // Keep the local guest cart intact if the merge call fails -- matches
    // legacy's behavior of never losing the guest cart on a failed merge.
  }
}
```

- [ ] **Step 2: Wire it into `components/auth/login-form.tsx`**

Add the import:

```typescript
import { mergeGuestCartAfterAuth } from "@/lib/cart-merge";
```

In `onSubmit`, add `await mergeGuestCartAfterAuth();` immediately before the existing `router.push(safeCallbackUrl(callbackUrl));` line, so the success branch becomes:

```typescript
    await mergeGuestCartAfterAuth();
    router.push(safeCallbackUrl(callbackUrl));
    router.refresh();
```

- [ ] **Step 3: Wire it into `components/auth/register-form.tsx`**

Same change: add the import, and add `await mergeGuestCartAfterAuth();` immediately before `router.push(safeCallbackUrl(callbackUrl));`.

- [ ] **Step 4: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 5: Commit**

```bash
git add lib/cart-merge.ts components/auth/login-form.tsx components/auth/register-form.tsx
git commit -m "Merge guest cart into account on login and register"
```

---

### Task 10: Product icon mapping

**Files:**
- Create: `components/shop/product-icon.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import {
  Package,
  Wrench,
  HardHat,
  Plug,
  Box,
  Zap,
  Shield,
  Settings as SettingsIcon,
  Building2,
  Ruler,
  Cog,
  Cpu,
  type LucideIcon,
} from "lucide-react";

const ICON_MAP: Record<string, LucideIcon> = {
  package: Package,
  wrench: Wrench,
  "hard-hat": HardHat,
  plug: Plug,
  box: Box,
  bolt: Zap,
  shield: Shield,
  cog: SettingsIcon,
  building: Building2,
  ruler: Ruler,
  screw: Cog,
  processor: Cpu,
};

export function ProductIcon({ icon, className }: { icon: string; className?: string }) {
  const Icon = ICON_MAP[icon] ?? Package;
  return <Icon className={className} />;
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 3: Commit**

```bash
git add components/shop/product-icon.tsx
git commit -m "Add product icon mapping (Unicons names to lucide-react)"
```

---

### Task 11: Add-to-cart button

**Files:**
- Create: `components/shop/add-to-cart-button.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useCartStore } from "@/stores/cart";

export function AddToCartButton({ productId, stock }: { productId: string; stock: number }) {
  const add = useCartStore((state) => state.add);
  const items = useCartStore((state) => state.items);
  const [message, setMessage] = useState<string | null>(null);

  const currentQty = items.find((item) => item.id === productId)?.qty ?? 0;

  function handleClick() {
    if (stock <= 0) {
      setMessage("That product is out of stock");
      return;
    }
    if (currentQty >= stock) {
      setMessage(`Only ${stock} in stock`);
      return;
    }
    add(productId, stock);
    setMessage("Added to cart");
  }

  return (
    <div className="mt-3">
      <Button type="button" onClick={handleClick} disabled={stock <= 0} className="w-full">
        {stock <= 0 ? "Notify me" : "Add to cart"}
      </Button>
      {message && <p className="mt-1 text-xs text-jnl-muted">{message}</p>}
    </div>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 3: Commit**

```bash
git add components/shop/add-to-cart-button.tsx
git commit -m "Add add-to-cart button component"
```

---

### Task 12: Product card

**Files:**
- Create: `components/shop/product-card.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import Image from "next/image";
import { ProductIcon } from "./product-icon";
import { AddToCartButton } from "./add-to-cart-button";
import type { ActiveProduct } from "@/lib/dal/products";

export function ProductCard({
  product,
  lowStockThreshold,
  whatsapp,
}: {
  product: ActiveProduct;
  lowStockThreshold: number;
  whatsapp: string;
}) {
  const stockLabel =
    product.stock === 0
      ? "Out of stock"
      : product.stock <= lowStockThreshold
        ? `Only ${product.stock} left`
        : `${product.stock} in stock`;
  const stockClass =
    product.stock === 0
      ? "text-destructive"
      : product.stock <= lowStockThreshold
        ? "text-amber-600"
        : "text-jnl-accent";

  const priceDollars = product.priceCents / 100;
  const priceDisplay =
    priceDollars % 1 === 0
      ? priceDollars.toLocaleString("en-CA")
      : priceDollars.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="flex flex-col rounded-lg border border-jnl-line p-4">
      <div className="relative mb-3 flex h-40 w-full items-center justify-center overflow-hidden rounded-md bg-jnl-bg">
        {product.image ? (
          <Image src={product.image} alt={product.name} fill className="object-cover" />
        ) : (
          <ProductIcon icon={product.icon} className="h-12 w-12 text-jnl-muted" />
        )}
      </div>
      <p className="text-xs font-medium uppercase tracking-wide text-jnl-muted">
        {product.category}
      </p>
      <h3 className="mt-1 font-semibold">{product.name}</h3>
      <p className="mt-1 text-sm text-jnl-muted">{product.description}</p>
      <div className="mt-3 flex items-center justify-between">
        <span className="font-semibold">
          {priceDisplay} <small className="text-jnl-muted">CAD</small>
        </span>
        <span className={`text-sm ${stockClass}`}>{stockLabel}</span>
      </div>
      {product.sku && <p className="mt-1 text-xs text-jnl-muted">SKU {product.sku}</p>}
      <AddToCartButton productId={product.id} stock={product.stock} />
      {whatsapp && (
        <a
          href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(
            `Hi, I want to order: ${product.name}`
          )}`}
          className="mt-2 text-center text-sm text-jnl-accent-2"
          target="_blank"
          rel="noopener noreferrer"
        >
          WhatsApp
        </a>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 3: Commit**

```bash
git add components/shop/product-card.tsx
git commit -m "Add product card with three-tier stock indicator"
```

---

### Task 13: Shop grid (search and category filtering)

**Files:**
- Create: `components/shop/shop-grid.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { ProductCard } from "./product-card";
import type { ActiveProduct } from "@/lib/dal/products";

export function ShopGrid({
  products,
  lowStockThreshold,
  whatsapp,
}: {
  products: ActiveProduct[];
  lowStockThreshold: number;
  whatsapp: string;
}) {
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");

  const categories = useMemo(() => {
    const unique = new Set(products.map((product) => product.category).filter(Boolean));
    return ["All", ...unique];
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((product) => {
      const inCategory = category === "All" || product.category === category;
      const matchesQuery =
        q === "" ||
        `${product.name} ${product.description} ${product.sku}`.toLowerCase().includes(q);
      return inCategory && matchesQuery;
    });
  }, [products, category, query]);

  return (
    <div id="shop-grid" className="mx-auto max-w-6xl px-4 py-12">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={category === cat}
              onClick={() => setCategory(cat)}
              className={`rounded-full border px-3 py-1 text-sm ${
                category === cat ? "border-jnl-accent bg-jnl-accent text-white" : "border-jnl-line"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 rounded-md border border-jnl-line px-3 py-1.5">
          <Search className="h-4 w-4 text-jnl-muted" />
          <input
            type="search"
            placeholder="Search products"
            aria-label="Search products"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-40 text-sm outline-none"
          />
        </label>
      </div>
      <p className="mb-4 text-sm text-jnl-muted">
        {filtered.length} product{filtered.length === 1 ? "" : "s"}
        {query && ` for "${query}"`}
      </p>
      {filtered.length === 0 ? (
        <p className="py-12 text-center text-jnl-muted">No products match your search.</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              lowStockThreshold={lowStockThreshold}
              whatsapp={whatsapp}
            />
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 3: Commit**

```bash
git add components/shop/shop-grid.tsx
git commit -m "Add shop grid with client-side search and category filtering"
```

---

### Task 14: Shop hero carousel

**Files:**
- Create: `components/shop/shop-hero.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Slide = { img: string; title: string; text: string };

const FALLBACK_SLIDE: Slide = {
  img: "/img/warehouse.jpg",
  title: "Industrial supply, ready to ship",
  text: "Valves, safety gear and electrical stock held in inventory.",
};

export function ShopHero({ slides }: { slides: Slide[] }) {
  const items = slides.length > 0 ? slides : [FALLBACK_SLIDE];
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (items.length <= 1 || paused) return;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;
    const interval = setInterval(() => {
      setIndex((current) => (current + 1) % items.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [items.length, paused]);

  function go(delta: number) {
    setIndex((current) => (current + delta + items.length) % items.length);
  }

  const slide = items[index];

  return (
    <section
      className="relative flex min-h-[70vh] items-center justify-center overflow-hidden text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(event) => {
        touchStartX.current = event.touches[0].clientX;
      }}
      onTouchEnd={(event) => {
        if (touchStartX.current === null) return;
        const delta = event.changedTouches[0].clientX - touchStartX.current;
        if (Math.abs(delta) > 40) go(delta > 0 ? -1 : 1);
        touchStartX.current = null;
      }}
    >
      <Image src={slide.img} alt="" fill priority className="object-cover" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/20 to-black/70" />
      <div className="relative z-10 mx-auto max-w-2xl px-4 text-center">
        <p className="mb-4 inline-flex rounded-full bg-white/10 px-4 py-1 text-sm">
          JNL Shop · Canada
        </p>
        <h1 className="text-4xl font-bold sm:text-5xl">
          JNL <em className="text-jnl-accent">SHOP</em>
        </h1>
        <h2 className="mt-4 text-lg font-medium">{slide.title}</h2>
        <p className="mt-2 text-white/90">{slide.text}</p>
        <Link
          href="#shop-grid"
          className="mt-6 inline-block rounded-md bg-jnl-accent px-5 py-2.5 font-medium"
        >
          Browse products
        </Link>
      </div>
      {items.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => go(-1)}
            className="absolute left-4 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => go(1)}
            className="absolute right-4 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 gap-2">
            {items.map((_, slideIndex) => (
              <button
                key={slideIndex}
                type="button"
                aria-label={`Go to slide ${slideIndex + 1}`}
                aria-pressed={slideIndex === index}
                onClick={() => setIndex(slideIndex)}
                className={`h-2 w-2 rounded-full ${
                  slideIndex === index ? "bg-jnl-accent" : "bg-white/40"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors. If lint flags `react-hooks/set-state-in-effect` anywhere, this component doesn't call `setState` synchronously in an effect body (the `setInterval`/`matchMedia` check only reads a value and returns early, or schedules an async interval callback) — if it still fires, apply the same narrowly-scoped `eslint-disable-next-line` pattern used in the Foundation and Public Marketing Pages phases.

- [ ] **Step 3: Commit**

```bash
git add components/shop/shop-hero.tsx
git commit -m "Add shop hero carousel"
```

---

### Task 15: Cart link and sign-out button

**Files:**
- Create: `components/shop/cart-link.tsx`
- Create: `components/shop/sign-out-button.tsx`

- [ ] **Step 1: Write `components/shop/cart-link.tsx`**

```tsx
"use client";

import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { useCartStore, selectCartQty } from "@/stores/cart";

export function CartLink() {
  const qty = useCartStore(selectCartQty);

  return (
    <Link href="/cart" aria-label={`Cart: ${qty} item(s)`} className="flex items-center gap-1">
      <ShoppingCart className="h-5 w-5" />
      <span className="text-sm font-medium">{qty}</span>
    </Link>
  );
}
```

- [ ] **Step 2: Write `components/shop/sign-out-button.tsx`**

```tsx
"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  const router = useRouter();

  async function handleClick() {
    await fetch("/api/auth/logout", { method: "POST" });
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

- [ ] **Step 3: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 4: Commit**

```bash
git add components/shop/cart-link.tsx components/shop/sign-out-button.tsx
git commit -m "Add cart link and sign-out button for the shop navbar"
```

---

### Task 16: Shop header (lean navbar)

**Files:**
- Create: `components/shop/shop-header.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import Link from "next/link";
import { getSettingsForHeader } from "@/lib/dal/settings";
import { getCurrentUser } from "@/lib/dal/auth";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { CartLink } from "./cart-link";
import { SignOutButton } from "./sign-out-button";

export async function ShopHeader() {
  const [settings, user] = await Promise.all([getSettingsForHeader(), getCurrentUser()]);

  return (
    <header className="sticky top-0 z-20 border-b border-jnl-line bg-jnl-navy text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="font-semibold">
          {settings.name}
        </Link>
        <span className="text-sm font-semibold uppercase tracking-wide">JNL SHOP</span>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          {user && (
            <>
              <Link href="/account" className="text-sm">
                Account
              </Link>
              <SignOutButton />
            </>
          )}
          <CartLink />
        </div>
      </div>
    </header>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 3: Commit**

```bash
git add components/shop/shop-header.tsx
git commit -m "Add shop lean navbar header"
```

---

### Task 17: Cart hydration and server sync

**Files:**
- Create: `components/shop/cart-hydrator.tsx`
- Create: `components/shop/cart-server-sync.tsx`

- [ ] **Step 1: Write `components/shop/cart-hydrator.tsx`**

```tsx
"use client";

import { useEffect, useRef } from "react";
import { useCartStore, type CartLine } from "@/stores/cart";

export function CartHydrator({ initialItems }: { initialItems: CartLine[] }) {
  const setItems = useCartStore((state) => state.setItems);
  const didHydrate = useRef(false);

  useEffect(() => {
    if (didHydrate.current) return;
    didHydrate.current = true;
    setItems(initialItems);
  }, [initialItems, setItems]);

  return null;
}
```

- [ ] **Step 2: Write `components/shop/cart-server-sync.tsx`**

```tsx
"use client";

import { useEffect, useRef } from "react";
import { useCartStore } from "@/stores/cart";

export function CartServerSync({ isAuthenticated }: { isAuthenticated: boolean }) {
  const items = useCartStore((state) => state.items);
  const skipNextSync = useRef(true);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (skipNextSync.current) {
      skipNextSync.current = false;
      return;
    }
    fetch("/api/cart", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    }).catch(() => {});
  }, [items, isAuthenticated]);

  return null;
}
```

- [ ] **Step 3: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors. (Neither component calls `setState` synchronously in an effect body — `CartHydrator`'s `setItems` is a Zustand store action, not a React `useState` setter, so `react-hooks/set-state-in-effect` does not apply here; `CartServerSync` only performs a `fetch` side effect.)

- [ ] **Step 4: Commit**

```bash
git add components/shop/cart-hydrator.tsx components/shop/cart-server-sync.tsx
git commit -m "Add cart server hydration and sync-back components"
```

---

### Task 18: Shop route-scoped layout

**Files:**
- Create: `app/shop/layout.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import { getCurrentUser } from "@/lib/dal/auth";
import { getCartForUser } from "@/lib/dal/cart";
import { ShopHeader } from "@/components/shop/shop-header";
import { CartHydrator } from "@/components/shop/cart-hydrator";
import { CartServerSync } from "@/components/shop/cart-server-sync";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const initialItems = user ? await getCartForUser(user.id) : [];

  return (
    <>
      {user && <CartHydrator initialItems={initialItems} />}
      <CartServerSync isAuthenticated={!!user} />
      <ShopHeader />
      <main>{children}</main>
    </>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all three succeed with no errors.

- [ ] **Step 3: Commit**

```bash
git add app/shop/layout.tsx
git commit -m "Add shop route-scoped layout with cart hydration"
```

---

### Task 19: Shop page

**Files:**
- Create: `app/shop/page.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import type { Metadata } from "next";
import { getActiveProducts } from "@/lib/dal/products";
import { getSiteSettings, getShopSettings } from "@/lib/dal/settings";
import { ShopHero } from "@/components/shop/shop-hero";
import { ShopGrid } from "@/components/shop/shop-grid";
import { ContactSection } from "@/components/marketing/contact-section";

export const metadata: Metadata = {
  title: "JNL SHOP | Joneli Industries Inc.",
};

export default async function ShopPage() {
  const [products, settings, shopSettings] = await Promise.all([
    getActiveProducts(),
    getSiteSettings(),
    getShopSettings(),
  ]);

  return (
    <>
      <ShopHero slides={shopSettings.carousel} />
      <ShopGrid
        products={products}
        lowStockThreshold={shopSettings.lowStockThreshold}
        whatsapp={shopSettings.whatsapp}
      />
      <ContactSection
        heading="JNL Shop contact"
        email={shopSettings.shopEmail}
        phone={shopSettings.shopPhone}
        addr={settings.addr}
        hours={settings.hours}
      />
    </>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx prisma db seed
npm run build
npm run dev &
sleep 2
curl -s http://localhost:3000/shop | grep -o 'JNL.*SHOP'
curl -s http://localhost:3000/shop | grep -o 'Browse products'
curl -s http://localhost:3000/shop | grep -o 'Industrial Gate Valve'
curl -s http://localhost:3000/shop | grep -o 'JNL Shop contact'
kill %1
```

Expected: build succeeds; all greps find their text (the seeded demo product "Industrial Gate Valve" confirms real product data renders, not an empty grid).

- [ ] **Step 3: Commit**

```bash
git add app/shop/page.tsx
git commit -m "Add shop page"
```

---

### Task 20: Cart line and cart summary components

**Files:**
- Create: `components/shop/cart-line.tsx`
- Create: `components/shop/cart-summary.tsx`

- [ ] **Step 1: Write `components/shop/cart-line.tsx`**

```tsx
"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { ProductIcon } from "./product-icon";
import { useCartStore } from "@/stores/cart";
import type { ActiveProduct } from "@/lib/dal/products";

export function CartLine({ product, qty }: { product: ActiveProduct; qty: number }) {
  const setQty = useCartStore((state) => state.setQty);
  const remove = useCartStore((state) => state.remove);
  const lineDollars = (product.priceCents * qty) / 100;

  return (
    <div className="flex items-center gap-4 border-b border-jnl-line py-4 last:border-b-0">
      <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-md bg-jnl-bg">
        {product.image ? (
          <Image src={product.image} alt={product.name} fill className="object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center">
            <ProductIcon icon={product.icon} className="h-6 w-6 text-jnl-muted" />
          </div>
        )}
      </div>
      <div className="flex-1">
        <p className="font-medium">{product.name}</p>
        <p className="text-sm text-jnl-muted">
          {(product.priceCents / 100).toFixed(2)} each
          {product.sku ? ` · SKU ${product.sku}` : ""}
        </p>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQty(product.id, qty - 1, product.stock)}
            className="h-7 w-7 rounded border border-jnl-line"
            aria-label="Decrease quantity"
          >
            −
          </button>
          <span className="w-6 text-center">{qty}</span>
          <button
            type="button"
            onClick={() => setQty(product.id, qty + 1, product.stock)}
            className="h-7 w-7 rounded border border-jnl-line"
            aria-label="Increase quantity"
          >
            +
          </button>
        </div>
      </div>
      <p className="font-medium">${lineDollars.toFixed(2)}</p>
      <button
        type="button"
        onClick={() => remove(product.id)}
        aria-label={`Remove ${product.name}`}
        className="text-jnl-muted"
      >
        <X className="h-5 w-5" />
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Write `components/shop/cart-summary.tsx`**

```tsx
"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export function CartSummary({
  subtotalCents,
  isAuthenticated,
}: {
  subtotalCents: number;
  isAuthenticated: boolean;
}) {
  return (
    <div className="rounded-lg border border-jnl-line p-6">
      <div className="flex items-center justify-between text-sm">
        <span>Subtotal (before shipping &amp; tax)</span>
        <span className="font-medium">${(subtotalCents / 100).toFixed(2)}</span>
      </div>
      <div className="mt-2 flex items-center justify-between text-sm text-jnl-muted">
        <span>Shipping</span>
        <span>Calculated from your postal code</span>
      </div>
      <div className="mt-2 flex items-center justify-between text-sm text-jnl-muted">
        <span>Tax</span>
        <span>Calculated by destination</span>
      </div>
      <Link href="/checkout">
        <Button type="button" className="mt-6 w-full">
          Proceed to checkout
        </Button>
      </Link>
      <Link href="/shop" className="mt-3 block text-center text-sm text-jnl-muted">
        Continue shopping
      </Link>
      <p className="mt-4 text-xs text-jnl-muted">
        Secure card payment · CAD ·{" "}
        {isAuthenticated
          ? "Cart saved to your account"
          : "Guest cart — you can create an account at checkout"}
      </p>
    </div>
  );
}
```

(The `/checkout` link doesn't resolve to a real page yet — that route is built in the Checkout & Payments phase. This matches how earlier phases linked to `/shop` before this phase existed.)

- [ ] **Step 3: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 4: Commit**

```bash
git add components/shop/cart-line.tsx components/shop/cart-summary.tsx
git commit -m "Add cart line item and summary components"
```

---

### Task 21: Cart view

**Files:**
- Create: `components/shop/cart-view.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
"use client";

import Link from "next/link";
import { useCartStore } from "@/stores/cart";
import { CartLine } from "./cart-line";
import { CartSummary } from "./cart-summary";
import type { ActiveProduct } from "@/lib/dal/products";

export function CartView({
  products,
  isAuthenticated,
}: {
  products: ActiveProduct[];
  isAuthenticated: boolean;
}) {
  const items = useCartStore((state) => state.items);

  const lines = items
    .map((item) => {
      const product = products.find((p) => p.id === item.id);
      return product ? { product, qty: item.qty } : null;
    })
    .filter((line): line is { product: ActiveProduct; qty: number } => line !== null);

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-lg font-semibold">Your cart is empty</p>
        <Link
          href="/shop"
          className="mt-4 inline-block rounded-md bg-jnl-accent px-5 py-2.5 text-white"
        >
          Browse the JNL Shop
        </Link>
      </div>
    );
  }

  const subtotalCents = lines.reduce((sum, line) => sum + line.product.priceCents * line.qty, 0);

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="mb-6 text-2xl font-semibold">Your cart</h1>
      <div className="grid gap-8 lg:grid-cols-[1.6fr_0.9fr]">
        <div className="rounded-lg border border-jnl-line p-6">
          {lines.map((line) => (
            <CartLine key={line.product.id} product={line.product} qty={line.qty} />
          ))}
        </div>
        <CartSummary subtotalCents={subtotalCents} isAuthenticated={isAuthenticated} />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 3: Commit**

```bash
git add components/shop/cart-view.tsx
git commit -m "Add cart view orchestrating lines and summary"
```

---

### Task 22: Cart page

**Files:**
- Create: `app/cart/page.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/dal/auth";
import { getActiveProducts } from "@/lib/dal/products";
import { CartView } from "@/components/shop/cart-view";

export const metadata: Metadata = {
  title: "Cart | Joneli Industries Inc.",
};

export default async function CartPage() {
  const [user, products] = await Promise.all([getCurrentUser(), getActiveProducts()]);

  return <CartView products={products} isAuthenticated={!!user} />;
}
```

- [ ] **Step 2: Verify**

```bash
npm run build
npm run dev &
sleep 2
curl -s http://localhost:3000/cart | grep -o 'Your cart is empty'
curl -s http://localhost:3000/cart | grep -o 'Browse the JNL Shop'
kill %1
```

Expected: build succeeds; both greps find their text (a fresh browser session has no cart items yet, so the empty state is what actually renders — this is the correct, expected result, not a bug).

- [ ] **Step 3: Commit**

```bash
git add app/cart/page.tsx
git commit -m "Add cart page"
```

---

### Task 23: Final verification against the spec

No new files — this task re-verifies everything built in Tasks 1–22 together, end to end.

- [ ] **Step 1: Full suite**

```bash
npx vitest run
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all four succeed with no errors.

- [ ] **Step 2: End-to-end authenticated cart flow**

```bash
docker compose up -d --wait
npx prisma db seed
npm run dev &
sleep 2

EMAIL="shop-cart-check-$RANDOM@example.com"
COOKIE=$(curl -s -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d "{\"name\":\"Cart Check\",\"email\":\"$EMAIL\",\"password\":\"whatever12345\"}" -i | grep -i '^set-cookie' | sed 's/.*jnl_session=\([^;]*\).*/\1/')

echo "=== empty cart for a brand-new account ==="
curl -s http://localhost:3000/api/cart -H "Cookie: jnl_session=$COOKIE"

echo "=== fetch a real seeded product id to add ==="
PRODUCT_ID=$(node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.product.findFirst({ where: { active: true } }).then((p) => { console.log(p.id); return prisma.\$disconnect(); });
")

echo "=== PUT a cart with that product, qty 2 ==="
curl -s -X PUT http://localhost:3000/api/cart -H "Content-Type: application/json" -H "Cookie: jnl_session=$COOKIE" -d "{\"items\":[{\"id\":\"$PRODUCT_ID\",\"qty\":2}]}"

echo "=== confirm GET reflects it ==="
curl -s http://localhost:3000/api/cart -H "Cookie: jnl_session=$COOKIE"

kill %1
```

Expected: the first `GET` returns `{"items":[]}`; the `PUT` returns `{"items":[{"id":"<PRODUCT_ID>","qty":2}]}`; the final `GET` returns the same thing — confirming the cart genuinely persists server-side for a signed-in customer.

- [ ] **Step 3: Verify the merge-on-login flow**

```bash
npm run dev &
sleep 2

EMAIL2="shop-merge-check-$RANDOM@example.com"
curl -s -X POST http://localhost:3000/api/auth/register -H "Content-Type: application/json" -d "{\"name\":\"Merge Check\",\"email\":\"$EMAIL2\",\"password\":\"whatever12345\"}" > /dev/null

COOKIE2=$(curl -s -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL2\",\"password\":\"whatever12345\"}" -i | grep -i '^set-cookie' | sed 's/.*jnl_session=\([^;]*\).*/\1/')

PRODUCT_ID=$(node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.product.findFirst({ where: { active: true } }).then((p) => { console.log(p.id); return prisma.\$disconnect(); });
")

echo "=== simulate a guest cart being merged in (3 + 4 should cap at 7, well under 99) ==="
curl -s -X PUT http://localhost:3000/api/cart -H "Content-Type: application/json" -H "Cookie: jnl_session=$COOKIE2" -d "{\"items\":[{\"id\":\"$PRODUCT_ID\",\"qty\":3}]}" > /dev/null
curl -s -X POST http://localhost:3000/api/cart/merge -H "Content-Type: application/json" -H "Cookie: jnl_session=$COOKIE2" -d "{\"items\":[{\"id\":\"$PRODUCT_ID\",\"qty\":4}]}"

kill %1
```

Expected: the merge response shows `{"items":[{"id":"<PRODUCT_ID>","qty":7}]}` — quantities added, not replaced, confirming the merge semantics (this exercises the same `mergeCartForUser` function the login/register forms call client-side via `lib/cart-merge.ts`, just invoked directly here since a real browser session is needed to exercise the UI trigger itself).

- [ ] **Step 4: Confirm every spec requirement has a corresponding implementation**

Re-read `docs/superpowers/specs/2026-12-01-shop-and-cart-design.md` section by section:
- ✅ `/shop` and `/cart` share a route-scoped lean-navbar layout — Task 16, 18.
- ✅ Shop hero carousel (autoplay, pause on hover/focus, `prefers-reduced-motion`, swipe, arrows/dots) — Task 14.
- ✅ Category chips derived client-side, search client-side (name+description+sku) — Task 13.
- ✅ No sort, no pagination — Task 13 (confirmed by absence).
- ✅ Product card with three-tier stock indicator (wiring up `lowStockThreshold`) — Task 12.
- ✅ Icon mapping (Unicons → lucide-react) — Task 10.
- ✅ Guest cart (Zustand + persist), logged-in cart (server-side via DAL/API) — Tasks 2, 6, 7.
- ✅ Merge-on-login semantics (quantities add, capped at 99) — Task 2 (`mergeCartForUser`), Task 9 (wired into auth forms), verified live in Step 3 above.
- ✅ Stale/inactive product handling (`cleanCartItems`) — Task 2.
- ✅ Cart page two-column layout, relabeled subtotal row, empty state — Tasks 20, 21, 22.
- ✅ Navbar cart icon with live count — Task 15 (`CartLink`).
- ✅ `DELETE /api/cart` ported for completeness even though legacy's own UI never calls it — Task 7.

No gaps found.

No commit for this task — it only confirms prior commits are correct. If any check fails, go back to the relevant task and fix it before considering this phase complete.
