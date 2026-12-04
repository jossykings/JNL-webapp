# Cloudinary Product Images Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current client-side canvas-resize-to-base64 product image flow with a real image host: a staff-gated server route that uploads to Cloudinary and returns a URL.

**Architecture:** A generic `POST /api/admin/uploads/image` route (reused later by the Settings CRUD plan for logo/hero/carousel images) validates and uploads a file via a small `lib/cloudinary.ts` wrapper around the official SDK, configured from three new env vars. A new `CloudinaryImageUpload` client component replaces the canvas-resize code in `product-form.tsx`. `Product.image` keeps its existing string column — it just holds a Cloudinary URL instead of base64 now.

**Tech Stack:** Next.js 16 App Router (Node runtime route handler), `cloudinary` SDK (new dependency), existing `requireStaff`/`AuthError` auth pattern, Vitest.

**Test convention note:** This codebase never unit-tests code that calls a real external paid API — `lib/payments/stripe-provider.ts` (which calls the real Stripe API) has no test file at all; only pure-logic modules like `lib/payments/provider-mode.ts` are tested, and there is no `vi.mock` usage anywhere in the project. This plan follows that precedent: `validateImageFile()` (pure, no I/O) gets a real TDD unit test; `uploadImageToCloudinary()` (calls the real Cloudinary SDK) and the route handler itself are verified manually, not mocked.

---

## Task 1: Install the Cloudinary SDK

**Files:**
- Modify: `package.json`, `package-lock.json`

- [ ] **Step 1: Install**

Run: `npm install cloudinary`
Expected: `package.json` gains a `"cloudinary": "^..."` entry under `dependencies`.

- [ ] **Step 2: Verify**

Run: `npm ls cloudinary`
Expected: prints the installed version, no errors.

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add cloudinary dependency"
```

---

## Task 2: `lib/cloudinary.ts` — validation (TDD) and upload wrapper

**Files:**
- Create: `lib/cloudinary.ts`
- Create: `lib/cloudinary.test.ts`

- [ ] **Step 1: Write the failing tests for `validateImageFile`**

Create `lib/cloudinary.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { validateImageFile } from "./cloudinary";

describe("validateImageFile", () => {
  it("accepts a normal image file", () => {
    expect(validateImageFile({ type: "image/png", size: 1024 })).toBeNull();
  });

  it("rejects a non-image file", () => {
    expect(validateImageFile({ type: "application/pdf", size: 1024 })).toBe(
      "Only image files can be uploaded"
    );
  });

  it("rejects a file over 5MB", () => {
    expect(validateImageFile({ type: "image/png", size: 6 * 1024 * 1024 })).toBe(
      "Image must be 5MB or smaller"
    );
  });

  it("accepts a file exactly at the 5MB boundary", () => {
    expect(validateImageFile({ type: "image/jpeg", size: 5 * 1024 * 1024 })).toBeNull();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run lib/cloudinary.test.ts`
Expected: FAIL — `lib/cloudinary.ts` does not exist yet (`Cannot find module './cloudinary'`).

- [ ] **Step 3: Implement `lib/cloudinary.ts`**

Create `lib/cloudinary.ts`:

```ts
import { v2 as cloudinary } from "cloudinary";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

let configured = false;

function ensureConfigured(): void {
  if (configured) return;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Image upload is not configured");
  }
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  configured = true;
}

export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!file.type.startsWith("image/")) {
    return "Only image files can be uploaded";
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return "Image must be 5MB or smaller";
  }
  return null;
}

export async function uploadImageToCloudinary(buffer: Buffer): Promise<{ url: string }> {
  ensureConfigured();
  const dataUri = `data:application/octet-stream;base64,${buffer.toString("base64")}`;
  const result = await cloudinary.uploader.upload(dataUri, { folder: "jnl" });
  return { url: result.secure_url };
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run lib/cloudinary.test.ts`
Expected: PASS, all 4 assertions green.

- [ ] **Step 5: Commit**

```bash
git add lib/cloudinary.ts lib/cloudinary.test.ts
git commit -m "feat: add Cloudinary config, upload wrapper, and file validation"
```

---

## Task 3: Env vars

**Files:**
- Modify: `.env.example`

- [ ] **Step 1: Add the three Cloudinary vars**

Append to the end of `.env.example` (after the existing `DATABASE_URL=` line):

```
# --- Image uploads (Cloudinary) ---------------------------------------------
# From your Cloudinary dashboard. All three are required for the admin image
# upload route; without them it returns "Image upload is not configured".
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

- [ ] **Step 2: Commit**

```bash
git add .env.example
git commit -m "docs: add Cloudinary env vars to .env.example"
```

---

## Task 4: Upload API route

**Files:**
- Create: `app/api/admin/uploads/image/route.ts`

- [ ] **Step 1: Create the route**

Create `app/api/admin/uploads/image/route.ts`:

```ts
import { NextRequest, NextResponse } from "next/server";
import { requireStaff, AuthError } from "@/lib/dal/auth";
import { validateImageFile, uploadImageToCloudinary } from "@/lib/cloudinary";

export async function POST(request: NextRequest) {
  try {
    await requireStaff("admin");
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    throw err;
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 422 });
  }

  const validationError = validateImageFile(file);
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 422 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    const { url } = await uploadImageToCloudinary(buffer);
    return NextResponse.json({ url });
  } catch (err) {
    if (err instanceof Error && err.message === "Image upload is not configured") {
      return NextResponse.json({ error: "Image upload is not configured" }, { status: 500 });
    }
    return NextResponse.json({ error: "Could not upload image, please try again" }, { status: 502 });
  }
}
```

(No automated test for this route — see the plan header's "Test convention note." It's covered by Task 8's manual verification.)

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add app/api/admin/uploads/image/route.ts
git commit -m "feat: add staff-gated image upload route"
```

---

## Task 5: Allow Cloudinary's domain in next/image

**Files:**
- Modify: `next.config.ts`

- [ ] **Step 1: Add the remote pattern**

Replace the entire contents of `next.config.ts` with:

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Cache Components changes Next's rendering model so that dynamic data
  // reads require explicit "use cache" directives or Suspense boundaries.
  // This project's planned architecture uses plain async Server Components
  // calling DAL functions directly (traditional dynamic rendering), so both
  // features are explicitly disabled. `partialPrefetching` also requires
  // `cacheComponents` to be enabled, so it must stay false here too.
  cacheComponents: false,
  partialPrefetching: false,
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add next.config.ts
git commit -m "feat: allow next/image to optimize res.cloudinary.com"
```

---

## Task 6: CloudinaryImageUpload client component

**Files:**
- Create: `components/admin/cloudinary-image-upload.tsx`

- [ ] **Step 1: Create the component**

Create `components/admin/cloudinary-image-upload.tsx`:

```tsx
"use client";

import { useState } from "react";
import Image from "next/image";
import { showError } from "@/lib/toast";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export function CloudinaryImageUpload({
  value,
  onUploaded,
}: {
  value: string;
  onUploaded: (url: string) => void;
}) {
  const [isUploading, setIsUploading] = useState(false);

  async function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      showError("Only image files can be uploaded");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showError("Image must be 5MB or smaller");
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/admin/uploads/image", { method: "POST", body: formData });
    const data = await res.json().catch(() => null);
    setIsUploading(false);
    if (!res.ok) {
      showError(data?.error ?? "Could not upload image");
      return;
    }
    onUploaded(data.url);
  }

  return (
    <div>
      <input
        type="file"
        accept="image/*"
        onChange={handleChange}
        disabled={isUploading}
        className="mt-1 block"
      />
      {isUploading && <p className="mt-1 text-sm text-jnl-muted">Uploading...</p>}
      {value && !isUploading && (
        <Image
          src={value}
          alt="Preview"
          width={96}
          height={96}
          className="mt-2 h-24 w-24 rounded-md object-cover"
        />
      )}
    </div>
  );
}
```

This component depends on `lib/toast.ts` (`showError`), already built in the auth/toast plan, which must land first.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add components/admin/cloudinary-image-upload.tsx
git commit -m "feat: add CloudinaryImageUpload client component"
```

---

## Task 7: Wire the uploader into the product form and tighten validation

**Files:**
- Modify: `components/admin/product-form.tsx`
- Modify: `lib/validations/admin-products.ts`

- [ ] **Step 1: Replace `product-form.tsx`**

Replace the entire contents of `components/admin/product-form.tsx` with:

```tsx
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PRODUCT_ICONS } from "@/lib/validations/admin-products";
import { CloudinaryImageUpload } from "@/components/admin/cloudinary-image-upload";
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
        <CloudinaryImageUpload value={image} onUploaded={setImage} />
      </label>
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

This drops the `next/image` direct import, `MAX_DIMENSION`, and `resizeImageToDataUrl` entirely — `CloudinaryImageUpload` owns its own preview now.

- [ ] **Step 2: Tighten the `image` field's max length**

In `lib/validations/admin-products.ts`, change:

```ts
  image: z.string().max(2_000_000).optional(),
```

to:

```ts
  image: z.string().max(500).optional(),
```

A Cloudinary `secure_url` never approaches the old base64 ceiling; the tighter cap catches accidental misuse (e.g. someone pasting raw base64 back into the field).

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Verify existing DAL tests still pass**

Run: `npx vitest run lib/dal/admin-products.test.ts`
Expected: PASS — that test file only ever passes `image: ""`, well under the new 500-char cap.

- [ ] **Step 5: Commit**

```bash
git add components/admin/product-form.tsx lib/validations/admin-products.ts
git commit -m "feat: upload product images to Cloudinary instead of storing base64"
```

---

## Task 8: Final verification

**Files:** none (verification only)

- [ ] **Step 1: Full type check**

Run: `npx tsc --noEmit`
Expected: zero errors.

- [ ] **Step 2: Lint**

Run: `npm run lint`
Expected: zero errors.

- [ ] **Step 3: Full test suite**

Run: `npm test`
Expected: all tests pass, including the new `lib/cloudinary.test.ts`.

- [ ] **Step 4: Manual upload verification (requires real Cloudinary credentials in `.env`)**

Run: `npm run dev`, sign in as staff, go to `/admin/products`, open "New product", choose an image file under 5MB. Confirm: an "Uploading..." message appears briefly, then a preview thumbnail renders, and on save the product's `image` field (visible via `GET /api/admin/products`) is a `https://res.cloudinary.com/...` URL rather than a `data:` URL. Reload the page and confirm the image still renders (next/image successfully optimizes the remote host).

- [ ] **Step 5: Manual error-path verification**

With `CLOUDINARY_CLOUD_NAME`/`CLOUDINARY_API_KEY`/`CLOUDINARY_API_SECRET` temporarily unset, repeat the upload — confirm an error toast reading "Image upload is not configured" (not a raw SDK stack trace). Restore the env vars afterward. Separately, try uploading a non-image file (e.g. rename a `.txt` to pass the `accept` filter, or use `curl` directly against the route) — confirm a 422 with "Only image files can be uploaded".

- [ ] **Step 6: Commit (only if Step 4 or 5 surfaced fixes)**

If manual verification turned up any issue, fix it, then:

```bash
git add -A
git commit -m "fix: address issues found in Cloudinary upload manual verification"
```

If nothing needed fixing, there is nothing to commit for this task.
