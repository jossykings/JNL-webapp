# Cloudinary Product Images — Design Spec

## Context

Second of three specs decomposing a broader request (the other two:
auth context/header/toast, admin settings CRUD — see
`2026-12-04-auth-context-header-toast-design.md`). Replaces the
current product-image flow, which resizes the chosen file to a JPEG
`data:` URL entirely in the browser (`resizeImageToDataUrl()` in
`components/admin/product-form.tsx`) and stores that base64 blob
directly in `Product.image` (capped at 2MB by
`productUpsertSchema`), with a real image host: Cloudinary.

No changes to `Order`, `Cart`, or anything outside `Product` and the
admin upload path. Carousel slide images (`Settings.carousel`, edited
in the Settings CRUD spec) reuse the same upload component built here
— this spec's upload route is generic, not product-specific.

## Architecture

New dependency: `cloudinary` (official Node SDK, server-side only).

```
lib/cloudinary.ts                        -- configured cloudinary.v2 instance
app/api/admin/uploads/image/route.ts     -- POST, staff-gated
components/admin/cloudinary-image-upload.tsx  -- client upload control
```

**`lib/cloudinary.ts`**: calls `cloudinary.v2.config({ cloud_name,
api_key, api_secret })` from three new env vars —
`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
(added to `.env.example`, all required; the route 500s with a clear
"Image upload is not configured" error if any is missing, rather than
silently failing inside the Cloudinary SDK).

**`POST /api/admin/uploads/image`**: `requireStaff("admin")` first
(same pattern as every other admin route — 401 via `AuthError` if not
signed in). Reads a `multipart/form-data` body, pulls the single
`file` field. Server-side validation before ever calling Cloudinary:
`file.type` must start with `image/`, `file.size` must be ≤ 5MB
(matches the client-side guard below — defense in depth, since this is
a directly callable route, not just a hidden form). Converts to a
`Buffer`, calls `cloudinary.v2.uploader.upload` with the buffer (via
its data-URI form, the standard way to feed the Node SDK an in-memory
file) and `folder: "jnl"`. Returns `{ url: result.secure_url }` on
success; `{ error }` with 502 if Cloudinary itself errors, 422 for a
failed validation.

**`cloudinary-image-upload.tsx`** (client): a file input plus a
preview (reuses the existing `<Image>` preview markup already in
`product-form.tsx`). On file selection: client-side guard (same 5MB /
`image/*` check, so a bad file never leaves the browser), builds a
`FormData`, `POST`s to the route above, shows an inline "Uploading…"
state, and on success calls an `onUploaded(url: string)` prop. Errors
go through the `showError()` helper from the auth/toast spec (this
spec is sequenced after that one specifically so it can reuse this
helper rather than inventing its own error display).

`product-form.tsx` drops `resizeImageToDataUrl()` and its canvas
machinery entirely, replacing the current `<input type="file">` +
manual preview with `<CloudinaryImageUpload onUploaded={setImage} />`,
reusing its existing `image` state and existing `<Image>` preview
block as-is.

## Data model

No schema change. `Product.image` keeps its existing `String @default("")`
column — it now holds a Cloudinary `secure_url` (a few hundred
characters) instead of a multi-hundred-KB base64 string.
`productUpsertSchema`'s `image: z.string().max(2_000_000)` shrinks to
`z.string().max(500)`, since a URL never approaches the old base64
ceiling and the tighter cap catches accidental misuse of the field
(e.g. someone pasting raw data back in).

Existing products that already have a base64 `image` value keep
rendering exactly as they do today (`<Image>` handles `data:` URLs
fine) until an admin re-saves them through the new uploader — no
backfill migration, no forced re-upload.

## Next.js image config

`next.config.ts` adds:

```ts
images: {
  remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
},
```

so `next/image` can optimize the remote Cloudinary URL instead of
refusing to without an allow-listed host.

## Error handling

- Missing env config → 500, "Image upload is not configured" (caught
  before calling the Cloudinary SDK, not surfaced as a cryptic SDK
  error).
- Wrong file type / too large (client or server) → inline message /
  toast, no request sent to Cloudinary for the client-side case.
- Cloudinary API failure (network, quota, invalid credentials) → 502,
  generic "Could not upload image, please try again" (the SDK's raw
  error is logged server-side via the existing audit/logging
  convention, not shown to the admin).

## Testing

`lib/cloudinary.ts` itself has nothing to unit test (it's
configuration). The upload route is covered by one integration-style
test that mocks the Cloudinary SDK call (consistent with how
`lib/payments/stripe-provider.ts` is tested against a mocked Stripe
client rather than hitting the real API) and asserts: 401 when not
staff, 422 on a non-image/oversized file, 200 with `{ url }` on a
mocked successful upload. No component test for
`cloudinary-image-upload.tsx` (same no-jsdom rationale as the auth
spec).

## Out of scope

- Deleting the old Cloudinary asset when a product's image is
  replaced, or when a product is deleted — would need a stored
  `publicId` (a new column) and a `destroy()` call; left as a manual
  Cloudinary-console cleanup task. Not core to displaying images
  correctly, and not asked for.
- Any image transformation/cropping UI — the upload is used as-is;
  Cloudinary's own on-the-fly URL transforms are available later if
  ever needed, nothing here precludes that.
- Non-product images (logo, hero, carousel slides) are *supported* by
  this generic upload route and reused by the Settings CRUD spec, but
  wiring them up is that spec's job, not this one's.
