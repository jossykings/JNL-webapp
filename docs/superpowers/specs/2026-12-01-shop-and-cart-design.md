# Shop & Cart — Design Spec

## Context

Phase 4 of the migration. Covers the product catalog/shop page and the
cart. Checkout/payments, and admin product management (CRUD, image
upload), are later phases — this phase only displays products and lets a
shopper build a cart.

## Routing & layout

`/shop` and `/cart` share a route-scoped layout (`app/shop/layout.tsx` for
`/shop`, reused or mirrored for `/cart`) that renders the shop's "lean
navbar" instead of the main marketing header: logo, "JNL SHOP" wordmark,
theme toggle, account/sign-out (if signed in), search field, cart icon with
live count — no marketing nav links, no hamburger menu. This replaces
legacy's single shared header toggling a `shop-only` CSS class with a proper
Next.js layout composition; visual result is identical.

## Shop page (`/shop`)

**Server component** fetches the full active product list once via
`lib/dal/products.ts` (`getActiveProducts()`, new DAL module reading the
`Product` model already in the Foundation schema, filtered to
`active: true`) and passes it to a client component for interactive
filtering — matching legacy's "load once, filter in memory" behavior
exactly (no pagination, no server-side search).

- **Shop hero**: single static banner (not the rotating carousel — see
  below), "Browse products" button scrolling to the product grid. No quote
  CTA (legacy explicitly omits one here).
- **Carousel**: legacy's shop-only auto-rotating hero carousel (slides from
  `Settings.carousel`, autoplay ≥2.5s interval, pause on hover/focus,
  `prefers-reduced-motion` disables it, touch swipe, arrows/dots) — ported
  as a client component, same mechanics.
- **Category chips**: derived client-side from the distinct `category`
  values present in the loaded product list (not a separate admin-managed
  category list) — "All" plus whatever's present. Matches legacy.
- **Search**: client-side substring match against `name + description + sku`
  (concatenated, case-insensitive), live-filtering on every keystroke, no
  debounce needed (same as legacy — the dataset is small and filtering is
  synchronous). Category and search filters AND together.
- **No sort control, no pagination** — matches legacy (products render in
  their stored order).
- **Empty state**: "No products match your search" when the filtered list is empty.
- **Product card**: image (or icon fallback via the lucide-react mapping
  below) / category tag / name / description / price (site currency symbol,
  `CAD` label) / stock indicator / SKU (if set) / Add-to-cart button /
  WhatsApp order link (if `Settings.whatsapp` configured).
- **Stock indicator — fixed/completed per your decision**: three tiers
  instead of legacy's binary one — "In stock" (green) when
  `stock > lowStockThreshold`, **"Only N left"** (amber, new tier) when
  `0 < stock <= lowStockThreshold`, "Out of stock" (red, button disabled)
  when `stock === 0`. `lowStockThreshold` comes from `Settings` (already in
  the Foundation schema, default 5) — this finishes a setting that existed
  in legacy's data model but was never read anywhere.
- **Add-to-cart**: no quantity selector on the card (matches legacy) — each
  click adds 1 unit or increments the existing line by 1, capped at current
  stock. Toast feedback on success/out-of-stock/at-stock-limit.
- **Shop contact section**: the shared contact component from the Marketing
  Pages phase, heading "JNL Shop contact", using `Settings.shopEmail`/
  `shopPhone`.

### Icon mapping (legacy Unicons → lucide-react)

Legacy's curated admin icon-picker list, mapped 1:1 to `lucide-react`
components for the image-fallback display:

| Legacy (`Unicons` class suffix) | `lucide-react` component |
|---|---|
| `package` | `Package` |
| `wrench` | `Wrench` |
| `hard-hat` | `HardHat` |
| `plug` | `Plug` |
| `box` | `Box` |
| `bolt` | `Zap` |
| `shield` | `Shield` |
| `cog` | `Settings` (icon, not the page) |
| `building` | `Building2` |
| `ruler` | `Ruler` |
| `screw` | `Cog` (closest available; no direct "screw" icon in lucide) |
| `processor` | `Cpu` |

Any stored `icon` value not in this table falls back to `Package`, matching
legacy's fallback-to-`package` behavior for unrecognized values.

## Cart data model & API

Uses the `Cart`/`CartItem` models already in the Foundation Prisma schema.

- **Guest cart**: Zustand store (`stores/cart.ts`) with the `persist`
  middleware writing to `localStorage` — shape `{ items: [{id, qty}] }`,
  same as legacy's guest-cart shape. No server-side guest cart.
- **Logged-in cart**: server-side, via the DAL + API routes below. On
  sign-in, the Zustand store's guest items are POSTed to the merge endpoint,
  then the store is cleared and replaced with the server's merged result —
  same flow as legacy's `mergeCartAfterAuth()`.
- **Stale/inactive product handling**: every cart read/write (`PUT`,
  `/merge`) silently drops line items referencing a product that no longer
  exists or is inactive — matches legacy's `cleanCartItems()` behavior
  exactly, including the 100-raw-item slice and dedup-by-id.

**API routes** (`app/api/cart/**/route.ts`, customer-auth-gated via the
Auth phase's `requireCustomer()`):

| Route | Method | Behavior |
|---|---|---|
| `/api/cart` | GET | Returns `{ items, updatedAt }` for the signed-in customer's cart (empty if none exists yet). |
| `/api/cart` | PUT | Full replace (not patch) — body `{ items }`, cleaned (id validity, active-product check, qty clamped 1–99, max 100 items, deduped), creates the cart row if missing. |
| `/api/cart/merge` | POST | Body `{ items }` = the guest cart. Quantities **add** (not "one side wins") across existing + incoming, capped at 99 per item — exact algorithm from legacy. |
| `/api/cart` | DELETE | Empties the cart. (Legacy defines this route but never calls it from the UI — ported for API completeness/consistency, since "empty cart" is a reasonable thing to expose, but the client's own "clear cart after order" flow uses `PUT` with empty items, matching what legacy's UI actually does.) |

## Cart page (`/cart`)

Two-column layout (stacks to one column on narrow viewports): line items
(thumbnail, name, price-each + SKU, quantity stepper clamped to
`[1, stock]`, line total, remove button) and a summary card.

**Summary card**:
- "Subtotal (before shipping & tax)" **— relabeled from legacy's misleading
  "Estimated total"**, which never actually added shipping or tax despite
  implying it did; the underlying behavior (no shipping/tax shown here —
  that's only computed once a destination is known, at checkout) is
  unchanged, just the label is honest now.
- "Shipping" row: "Calculated from your postal code" (no number).
- "Tax" row: "Calculated by destination" (no number).
- "Proceed to checkout" button, "Continue shopping" link.
- Trust line noting whether the cart is saved to the account or is a guest
  cart.

**Empty state**: "Your cart is empty" / "Browse the JNL Shop" button.

Quantity stepper clamps `[1, stock]` client-side against the last-loaded
product snapshot (same staleness characteristic as legacy — stock isn't
re-fetched per click; the checkout-quote endpoint in the next phase is the
authoritative re-validation point).

## Navbar cart icon

Live count driven directly by the Zustand store's derived `cartQty` selector
(sum of all line quantities) — updates reactively on every store mutation,
no polling needed (React's own re-render on state change replaces legacy's
manual DOM-patching `badge()` function).

## Out of scope (later phases)

- Checkout, shipping/tax calculation, payment — Checkout & Payments phase.
- Admin product CRUD, image upload mechanism — Admin Dashboard phase.
- Order creation/history — Checkout & Payments / Customer Dashboard phases.

## Testing

Unit tests (Vitest, from the Auth phase) for: the cart-item cleaning/
validation logic, the merge-quantity-add algorithm, and the three-tier stock
indicator's threshold logic.
