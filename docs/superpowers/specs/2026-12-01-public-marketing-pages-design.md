# Public Marketing Pages — Design Spec

## Context

Phase 3 of the migration. Covers the Home, About, Project Engineering, and
Contact pages — the non-shop, non-account public surface of the site. Builds
on Foundation (DAL, header/footer, brand tokens) and Auth & Data Layer
(no direct dependency, but shares the Zod/react-hook-form convention).

Content and structure are ported exactly from the legacy behavioral research.
Two things change from legacy, both per the approved bug-fix policy and
noted inline below: Contact becomes a real route, and a duplicate-DOM-id bug
in the quote/contact honeypot fields is fixed.

## Pages & Routing

| Path | Server component | Notes |
|---|---|---|
| `/` | `app/page.tsx` | Home |
| `/about` | `app/about/page.tsx` | About |
| `/engineering` | `app/engineering/page.tsx` | Project Engineering, includes the quote form |
| `/contact` | `app/contact/page.tsx` | **New dedicated route** (fixed — see below) |

Each page is an `async` Server Component calling `lib/dal/settings.ts` (already
exists) for site copy, and — for Engineering — `lib/dal/projects.ts` (new, this
phase) for the portfolio. All four get real per-page `generateMetadata()`
(title/description), unlike legacy's single static `<meta>` block reused for
every route.

**Fixed:** legacy has no `#/contact` view at all — it falls through to the
Home page's default route handler and then scroll-jumps to an in-page anchor,
and `document.title` for that case resolves inconsistently (confirmed in
research: it briefly sets a less-descriptive title, then an unrelated
side-effect in the nav-brand code overwrites it back to Home's title). The
new app gives Contact a real route, real metadata, and renders just the
contact section (not the whole Home page) — same visual content, properly
addressable.

## Shared layout content (ported, no behavior change)

- **Header/footer**: already built in Foundation. The footer's four columns
  (brand/blurb, Company links, Customer links, contact block) and the
  `© {year} {company name}. All rights reserved.` line are unchanged from
  what Foundation already implemented — this phase adds no new footer
  content, just links to the two new pages below (`/about`, `/engineering`,
  `/contact` — `/contact` replacing the legacy `#/contact` hash).
- **WhatsApp floating button** and **theme toggle**: already built in
  Foundation; no changes.

## Home page (`/`)

Content order, top to bottom — identical to legacy:

1. **Hero** — single static hero (not a carousel; the carousel is shop-only,
   out of scope here). Headline = `Settings.hero`, tagline = `Settings.tag`,
   background = `Settings.heroImg` or a bundled fallback photo, legibility
   gradient overlay. Two buttons: "Project Engineering" → `/engineering`,
   "Visit the Shop" → `/shop` (shop route built in a later phase; link
   target is correct now, page doesn't exist until then).
2. **Stats strip** — hardcoded: "15+ Years experience", "200+ Projects
   delivered", "50+ Brands supplied", "24/7 Support". Not settings-driven,
   ported as literal copy.
3. **About section** — shared component, `Settings.about` text, same two
   hardcoded photos (`engineers.jpg`, `design.jpg`), same "Work with us" →
   `/contact` button. (Legacy embeds the full About section on Home; this
   phase keeps that — it's the same component reused on `/about` too.)
4. **"Two divisions" tiles** — hardcoded copy and photos: Project Engineering
   tile → `/engineering`, Distribution & Procurement tile → `/shop`.
5. **CTA banner** — hardcoded "Ready to start your project?" / "Send us your
   scope and we'll respond with a written quotation." / button → `/engineering#quote`.
6. **Contact section** — shared component (see below), heading "Contact us",
   using `Settings.email`/`Settings.phone` (not the shop-specific contact
   fields).

## About page (`/about`)

Short hero (headline/tagline = same `Settings.hero`/`tag` fields as Home,
background falls back to a different bundled photo — `construction.jpg` —
when no `Settings.heroImg` is set), single button "Talk to us" → `/contact`,
then the shared About section (same component as Home's, full content, not
a teaser). No contact form on this page — ported exactly, legacy doesn't put
one here either.

## Project Engineering page (`/engineering`)

1. Hero: hardcoded headline ("Project **Engineering**", with the emphasis
   style applied to "Engineering") and tagline, background `engineers.jpg`
   fallback. Two buttons: "Explore our services" (reveals the services
   section below — ported as a client-side expand/collapse, not a full page
   jump) and "Send a Quotation" → scrolls to the quote form on the same page.
2. **Services section** — hardcoded 4-item list (Design & Consulting /
   Installation & Commissioning / Project Management / Maintenance), hidden
   by default, revealed by the "Explore our services" button — ported
   exactly, including the hide-by-default behavior.
3. **Portfolio section** — reads `Project` rows via `lib/dal/projects.ts`
   (`getPublishedProjects()`). If the table is empty, falls back to the same
   3 hardcoded placeholder projects (photos: `construction.jpg`,
   `engineers.jpg`, `logistics.jpg`) legacy uses — this fallback is
   intentional, not a bug, and is kept exactly.
4. **Quote request form** (`id="quote"`, scroll target for the CTA links
   above and from Home/footer) — see below.
5. **Contact section** — shared component, heading "Talk to our engineers",
   same `Settings.email`/`phone`.

## Contact page (`/contact`)

Renders just the shared contact section (heading "Contact us" to match
Home's instance, since this route replaces that scroll-target), using
`Settings.email`/`phone`/`addr`/`hours`, plus the message form below.

## Shared contact section (component, used on Home/Engineering/Contact/Shop\*)

\* Shop's instance (heading "JNL Shop contact", using `Settings.shopEmail`/
`shopPhone`) is built in the Shop & Cart phase — this phase builds the
component generically enough to support that later call site, but doesn't
add the Shop page itself.

Two cards: "Reach us" (email/phone — passed in per page — plus
`Settings.addr`/`hours`, always the same regardless of page) and "Send a
message" (the contact form).

**Contact form fields**: Name, Email, hidden honeypot, message textarea.
**Fixed honeypot-id bug**: legacy's quote form and contact form both use the
DOM id `mw` for their honeypot field, and since both forms render
simultaneously on the Engineering page, the contact form's honeypot read
accidentally reads the quote form's hidden input instead of its own
(confirmed in research via full-page DOM inspection). The new implementation
gives each form a distinct, scoped honeypot field name (no shared global
ids at all, since React components don't need global DOM ids for this).

**Client validation**: none beyond HTML5 `required`/`type=email` — matches
legacy, which also has no client-side validation on this form; all real
validation is server-side (below), same as legacy's actual behavior.

**`POST /api/messages`**: `{ name, email, body, honeypot }`. If `honeypot` is
truthy: `200 { ok: true }`, nothing saved (fake success, same anti-bot
behavior as legacy). Else: `name`, `email`, `body` all required (`400` if
not); `email` must pass the standard format check; writes a `Message` row
(model already in the Foundation schema: `name`, `email`, `phone` — unused
here, stays empty — `message`, `status: 'new'`, `createdAt`). Rate limit:
20/min/IP, same bucket size as legacy's `rlPublicForm`.

## Quote request form (Engineering page only)

**Fields**: Name, Email, Phone, Company (optional), Service (`<select>`:
Design & Consulting / Installation & Commissioning / Project Management /
Maintenance / Other), Province/Territory (`<select>`, populated from the
same 13-entry Canadian list used elsewhere), Timeline (`<select>`: As soon
as possible / Within 1 month / 1–3 months / 3–6 months / Flexible), Project
details (`<textarea>`, required), hidden honeypot (own distinct field, see
fix above).

**Client validation**: only the "project details" field is required before
submit — matches legacy exactly (a conscious choice there, not an oversight,
since every other field has a server-side combination rule instead of a
blanket required flag).

**`POST /api/quotes`**: `{ name, email, phone, company, service, province,
timeline, details, honeypot }`. Honeypot trip → fake `200` success, nothing
saved. Else: `name` required; **at least one of `email` or `phone`**
required (not both — matches legacy's specific rule, stricter than the
client-side check); `details` required; email format checked only if an
email was actually provided. Writes a `Quote` row (model already in the
Foundation schema) with `status: 'new'`. Rate limit: 20/min/IP (legacy's
`rlPublicForm` bucket — confirmed in research that quotes use this stricter
bucket, not the more lenient-sounding `rlQuote` limiter that's actually used
elsewhere for checkout pricing, despite the naming).

## Page-view tracking

`POST /api/track` — called once per page navigation from a small client
component mounted in the root layout (replacing legacy's per-route-change
hash-router hook with a Next.js `usePathname()`-driven effect). Body:
`{ path }`. Server validates `path` matches `/^[\w/-]+$/` and increments a
counter, capped at 200 distinct tracked paths — same as legacy. Storage: a
`PageView` DAL write into `Settings.views` (the `Json` field already in the
Foundation schema) rather than a new table, matching how legacy stores it.
Displaying these counts is the Admin Dashboard phase's job (Stats tab) — this
phase only writes them.

## New DAL module

`lib/dal/projects.ts` — `getPublishedProjects()`, reading the `Project`
model (already in the Foundation schema: `title`, `summary`, `image`,
`status`). Admin CRUD for projects is speced in the Admin Dashboard phase;
this phase only reads.

## Scroll-reveal animation

A small reusable client component (`components/ui/reveal.tsx` or similar)
wraps a section and adds a fade/slide-in class once it intersects the
viewport (`IntersectionObserver`, threshold 0.1) — same visual effect as
legacy's `.rv`/`.in` class toggle, same `prefers-reduced-motion` fallback
(skip the animation, show immediately).

## Out of scope (later phases)

- Shop page, product search/filter, cart, and the Shop's own contact-section
  instance — Shop & Cart phase.
- Admin-side reading/management of Messages, Quotes, and Projects (CRUD) —
  Admin Dashboard phase.
- Displaying page-view counts — Admin Dashboard phase (Stats tab).

## Testing

Unit tests for the two new API routes' validation logic (honeypot handling,
the quote form's "email OR phone" rule, page-view path regex) using the
Vitest setup introduced in the Auth phase. No new infra needed.
