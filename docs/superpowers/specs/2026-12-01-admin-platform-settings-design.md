# Admin Dashboard — Platform & Settings — Design Spec

## Context

Phase 7b of the migration — the companion to the Admin Commerce Ops spec
(7a, which covers Sales/Products/Orders/Invoices/Payments/Quotes). This
phase covers **Messages, Projects, Staff, Customers, Settings, and Audit**.
(Legacy's separate Stats tab was merged into Sales per the approved
decision in 7a — it isn't a tab here either.)

Depends on Auth (staff sessions/roles, staff creation route already built
there), Public Marketing Pages (`Message`, `Project` models), and every
earlier phase for the Settings tab's reach (shipping/tax config feeds
Checkout & Payments; brand/contact fields feed every public page).

## Access model

| Tab | Role required |
|---|---|
| Messages | `admin` |
| Projects | `admin` |
| Staff | `super` |
| Customers | `super` |
| Settings | `super` |
| Audit | `super` |

Verified per-route against the actual middleware, same discipline as the
companion spec — not inferred from the admin nav's tab-hiding list.

## Messages tab — ported exactly, no changes

A read-only, newest-first list of contact-form submissions (name, email,
date, body). **No status, reply, or archive mechanism** — and none is
added here. This is a deliberate "leave alone" case: unlike Quotes (which
has a status field and a reply link, just with a broken status-save
route), Messages never had any partial reply/status feature in legacy to
finish — it's intentionally minimal by design, not broken, so nothing
changes.

**Audit**: none (matches legacy — no mutations happen on this tab).

## Projects tab

CRUD for the `Project` entity shown on the public Engineering page's
portfolio (title, summary/description, image — same client-side
resize-to-base64-JPEG image mechanism as Products).

**Fixed — missing edit capability**: legacy's UI only ever lets an admin
create a new project or delete one; there's no way to edit an existing
project's title/description/image, even though the server-side upsert
logic already supports it fully (the UI's save button simply never sends
the existing `id`, so every save creates a new row instead of updating).
The fix adds a proper edit flow (pre-filled form, submits with the
existing id) — mirroring exactly how the Products tab's edit flow already
works, since the server-side capability was already there, just unexposed.

**Validation**: title required, description and image length-capped same
as legacy (500 chars, 2MB encoded image).

**New — publish/unpublish toggle (not a legacy feature; required by a
decision made during the Public Marketing Pages phase)**: the public
Engineering page's portfolio (`lib/dal/projects.ts`) only shows projects
with `status: "published"`, rather than every row unconditionally as
legacy does — the `Project.status` field (added during Foundation,
default `"draft"`) was flagged by security review as a latent
information-disclosure risk once this tab starts creating real rows, since
nothing would otherwise exist to keep a draft project private. The create/
edit form therefore needs a Published/Draft toggle (defaulting to Draft on
create, matching the schema default), and the Projects list needs a status
badge so admins can see at a glance which projects are actually live on
the public page. This is the one deliberate departure from pure legacy
parity in this entire migration — tracked here because it changes default
visibility behavior, not because it's a new business feature being added
for its own sake.

**Audit**: `projects.saved`, `projects.deleted`.

## Staff tab

List (name, email, role), create, role change, remove — all `super` only.

- **Create**: name/email/password (≥8 chars) validated identically to
  customer registration; email uniqueness checked against both `Staff` and
  `User` tables (a staff email can't collide with a customer account, and
  vice versa — enforced symmetrically, matching legacy and the Auth
  phase's registration rule). Role: `admin` or `super`.
- **Role change**: must be exactly `admin` or `super`. Guarded by a
  "last super admin must remain" check.
- **Remove**: same last-super-admin guard.
- **The master-password login counts as a standing super admin** for the
  purpose of that guard, exactly as legacy — if `ADMIN_PASSWORD` is
  configured, the guard will permit removing/demoting every real staff
  super admin, since the master key is always available as a fallback.
  Ported as-is; this is documented legacy behavior, not an oversight to
  silently "fix," and changing it would alter who can access the dashboard
  under what configuration, which isn't this phase's call to make
  unilaterally.
- **No self-service password reset for staff** — matches legacy exactly
  (only a `super` admin recreating/removing an account can change who has
  access; there's no "staff forgot password" flow, unlike the customer-
  facing one built in the Auth phase).

**Audit**: `staff.created`, `staff.role_changed`, `staff.removed`.

## Customers tab — ported exactly, no changes

A read-only report: name, email, join date, status (always "active" — this
is a static display label in legacy, not a toggle; rendered as plain text
here too, not as something that looks interactive), order count, lifetime
spend (sum of all their orders' totals, regardless of payment status —
matches legacy's exact calculation, which isn't filtered to paid-only).
**No actions** — no "view this customer's orders," no disable/suspend. This
is another deliberate "leave alone": no partial admin-action feature
exists in legacy to finish, so none is invented here.

The lighter-weight customer picker (`/api/admin/customers/options`, usable
by any `admin`-role staff, not just `super`) that the Invoices tab's
customer-select consumes is specced in the companion (7a) spec, since
that's where it's actually used — this tab's own full report stays
`super`-only.

**Audit**: none.

## Settings tab

Single form, `super` only, covering every field that has a real effect
somewhere in the app:

- **Site identity**: name, logo, hero image, hero headline, tagline, about
  text, bank transfer details (free text, shown on invoices).
- **Contact**: email, phone, shop email, shop phone, address, hours,
  WhatsApp number, Google Analytics id.
- **Commerce config**: legal name, legal address, GST number, invoice
  number prefix, **invoice retention period in years** (fixed — see
  below), currency code (CAD/USD only, same restriction as legacy).
- **Tax**: per-province rate + label, and the shipping-taxability toggle.
- **Shipping**: free-shipping threshold, per-kg rate, max weight cutoff,
  a zone table (label/postal prefixes/base fee, up to 20 zones), and
  **delivery method editing** (fixed — see below).
- **Carousel**: edit existing slides' image/title/text, plus **add/remove
  a slide** (fixed — see below), capped at 6 slides (server-enforced,
  matching legacy).

**Fixed — three settings that validate server-side but have no UI
control in legacy**, all because the admin's save form simply never
included an input for them, not because of any deeper limitation:

1. **Invoice retention years** — now has a real input (1–30, same
   server-side bounds legacy already enforces).
2. **Shipping method editing** — legacy lets an admin configure zone
   fees/thresholds but never exposes the Standard/Express method labels,
   day-estimates, or express multiplier for editing, even though the save
   endpoint already accepts changes to them. Now editable.
3. **Carousel add/remove** — legacy's carousel editor can only modify
   slides that already exist; there's no "add a slide" or "remove a slide"
   control, so the admin is permanently stuck with however many slides
   were seeded. Now has add/remove controls, still capped at 6.

**Removed — a client-side dead reference, not a feature to finish**: the
public carousel component reads a `carouselInterval` setting that was
**never implemented on the server at all** (not in the default settings
shape, not accepted by the save endpoint) — unlike the three fixes above,
there's no existing server-side support to finish wiring up here, so this
isn't treated as a half-built feature. The dead client-side reference is
simply removed and the carousel keeps its fixed default interval, with no
admin override — matching what actually happens in legacy today in
practice, just without the confusing dead reference to a setting that
could never have worked.

**`lowStockThreshold`** is not part of this tab's scope to re-document —
it's already specced as wired up (with a real UI control here, same
numeric-input pattern as the other commerce settings) in the Shop & Cart
phase's spec, which is where the setting's effect is actually visible.

**Save behavior**: a targeted update (only fields actually present in the
request are changed; nested shipping/tax sub-fields are updated
field-by-field, not wholesale-replaced) — matches legacy's actual
`PUT` handler behavior, which already does this correctly (this is not one
of the bugs found; legacy's settings save is fine).

**Audit**: `settings.updated`, logging which top-level keys were touched
(not a before/after diff — matches legacy).

## Audit tab

Read-only, chronological, `super` only.

**Fixed — unexposed filter capability**: the underlying endpoint already
supports filtering by action, by actor, and a result-count limit (up to
500), but legacy's UI sends none of these — it's permanently stuck showing
the latest 100 entries with no way to narrow them down, even though the
capability was already built server-side. Adds a simple filter bar (action
text filter, actor filter, a result-count selector) that just uses the
parameters the endpoint already accepts — no new server-side capability,
just exposing what's already there.

**Ring-buffer behavior** (ported exactly): capped at 5000 total entries,
oldest trimmed first (FIFO), no archiving of trimmed entries. Each row:
timestamp, actor (+ role), action, target (+ id), and a truncated
JSON-details column.

**Audit**: the audit tab itself is never self-logging (matches legacy — no
entries exist for "viewed the audit log").

## Testing

Vitest coverage for: the projects-tab edit-vs-create fix, the staff
last-super-admin guard (including the master-password-counts-as-super
interaction, ported as-is), and the settings save's field-level targeted
update behavior.
