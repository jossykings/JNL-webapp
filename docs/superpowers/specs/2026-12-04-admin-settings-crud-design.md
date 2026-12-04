# Admin Platform Settings CRUD — Design Spec

## Context

Third of three specs decomposing a broader request (the other two:
auth context/header/toast, Cloudinary product images — see
`2026-12-04-auth-context-header-toast-design.md` and
`2026-12-04-cloudinary-product-images-design.md`). The `Settings`
Prisma model (a single row, `id = 1`, seeded once by `prisma/seed.ts`)
already backs the public site via read-only cached getters in
`lib/dal/settings.ts` and `lib/dal/checkout-config.ts` — name, hero
copy, contact info, shipping rules, tax rates, the shop carousel,
invoicing fields — but nothing lets an admin change any of it short of
editing the database directly. This spec adds that: a settings page
in the admin dashboard with full read/update access to every editable
field on the row.

No schema change. Depends on the Cloudinary spec's
`cloudinary-image-upload.tsx` for the logo/hero/carousel image fields
— **this spec is sequenced after it** for that reason.

## Data covered

Every `Settings` field except `id` (fixed at 1), `updatedAt`
(server-managed), and `views` (an internal page-view counter written
by `app/api/track/route.ts` and already surfaced read-only on
`/admin/sales` — not a "setting" and not editable here):

- **General**: `name`, `tag`, `hero`, `about`.
- **Contact & hours**: `email`, `phone`, `shopEmail`, `shopPhone`,
  `addr`, `hours`, `whatsapp`.
- **Branding**: `logo`, `heroImg` (both via the Cloudinary uploader),
  `gaId`.
- **Carousel**: `carousel` (`{ img, title, text }[]`) — repeatable
  rows, each image field via the Cloudinary uploader, add/remove row.
- **Shipping**: `shipping` (`ShippingConfig` from `lib/shipping.ts`):
  `freeOverCents`, `perKgCents`, `maxWeightKg` as scalar inputs;
  `zones` (`{ id, label, prefixes: string[], cents }[]`) and `methods`
  (`{ id, label, days, multiplier }[]`) as repeatable rows
  (`prefixes` edited as a comma-separated input, split/joined at the
  form boundary).
- **Tax**: `tax` (`{ onShipping?: boolean; rates?: Record<string, {
  rate, label }> }`): a checkbox for `onShipping`, repeatable rows for
  `rates` (`code`, `label`, `rate` as a percentage input converted
  to/from the stored decimal).
- **Invoicing**: `cur`, `currencyCode`, `invoicePrefix`,
  `invoiceRetentionYears`, `legalName`, `legalAddr`, `gstNumber`,
  `bank`, `lowStockThreshold`.

## Architecture

```
lib/dal/admin-settings.ts            -- getAdminSettings / updateAdminSettings
lib/validations/admin-settings.ts    -- zod schema, one optional field per setting
app/api/admin/settings/route.ts      -- GET, PATCH (staff-gated)
app/admin/settings/page.tsx          -- the page (client, same shape as admin/products/page.tsx)
components/admin/settings-form.tsx   -- the form, split into the sections above
```

**`getAdminSettings()`**: `prisma.settings.findUnique({ where: { id: 1 } })`.
In practice the seed script guarantees this row exists; if it's
somehow missing the DAL returns a fully-defaulted object (empty
strings, `tax: {}`, `shipping` matching `checkout-config.ts`'s
`DEFAULT_SHIPPING`, `carousel: []`) so the page always has something
to render rather than crashing.

**`updateAdminSettings(input)`**: same "only present fields are
written" partial-update discipline as `upsertAdminProduct` — omitting
a field always means "leave it alone," never "clear it." Internally
`prisma.settings.upsert({ where: { id: 1 }, create: {...with defaults
for required fields...}, update: {...only the provided keys...} })`,
so the very first PATCH ever made is safe even if the row is somehow
missing.

**`app/api/admin/settings/route.ts`**:
- `GET` — `requireStaff("admin")`, returns `{ settings }`.
- `PATCH` — `requireStaff("admin")`, body parsed against
  `settingsUpdateSchema` (every field optional, matching the DAL's
  partial-update contract), calls `updateAdminSettings`, logs via the
  existing `logAudit({ action: "settings.saved", ... })` convention,
  returns `{ settings }`.

Both invalidate the `getSettingsForHeader`/`getSiteSettings`/
`getShopSettings`/`getCheckoutConfig` reads implicitly — those are
`cache()`-scoped to a single request, not a persistent cache, so the
very next request picks up the change with no explicit invalidation
step needed.

**`app/admin/settings/page.tsx`**: client component following the
exact `admin/products/page.tsx` pattern — `useEffect` loads
`GET /api/admin/settings` once on mount, renders `<SettingsForm
settings={...} onSaved={reload} />`. Added as a `Settings` tab in
`app/admin/layout.tsx`'s `TABS` array.

**`components/admin/settings-form.tsx`**: one form, visually split
into the sections listed above (headings, not separate pages/tabs —
it's one PATCH on submit, not section-by-section saves, since the
fields are small enough in total to not need that complexity).
Repeatable-row sections (carousel slides, shipping zones, shipping
methods, tax rates) each get local add/remove-row state the same way
`product-form.tsx` manages its own local state before a single submit.
On submit: builds the full payload, `PATCH`es it, shows
`showSuccess("Settings saved")` / `showError(...)` (the toast spec's
helper — this spec reuses it the same way the Cloudinary spec does).

## Error handling

- 401 via the existing `AuthError`/`requireStaff` pattern if a session
  expires mid-edit.
- 422 on a schema validation failure (e.g. a non-numeric rate typed
  into a tax row) — surfaced via the same toast helper, not a silent
  failure.
- Comma-separated `prefixes` input that parses to an empty list after
  trimming is rejected client-side before submit (a zone with no
  prefixes can never match any postal code — this isn't a legacy
  behavior being preserved, it's a correctness guard specific to this
  new editor).

## Testing

Vitest coverage for `lib/dal/admin-settings.ts`: `updateAdminSettings`
only writes the fields present in its input (mirroring
`admin-products.test.ts`'s existing partial-update test), and the
upsert path creates a usable row when none exists. The validation
schema gets a couple of targeted cases (a tax rate row missing a
`code`, a shipping zone with an empty `prefixes` list) rather than
exhaustive coverage of every scalar field, which is mechanical and low
value here. No component test for `settings-form.tsx` (same no-jsdom
rationale as the other two specs in this group).

## Out of scope

- Any UI for the `views` counter beyond what `/admin/sales` already
  shows — it isn't a setting.
- Multi-currency support beyond the existing single `currencyCode` /
  `cur` symbol pair — editable here, not redesigned.
- Versioning/audit history of settings changes beyond the single
  `logAudit` call already used by every other admin mutation in this
  codebase.
