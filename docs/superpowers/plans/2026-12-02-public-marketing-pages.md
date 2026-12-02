# Public Marketing Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Home, About, Project Engineering, and Contact pages, ported behaviorally exact from legacy, with Contact as a real dedicated route (legacy had none) and the quote/contact-form honeypot-id collision fixed.

**Architecture:** Each page is an `async` Server Component calling the DAL directly for its initial data (`lib/dal/settings.ts`, `lib/dal/projects.ts`). Shared visual sections (Hero, About, Contact) are small server components composed per page; the two forms (contact message, quote request) are client components using `react-hook-form` + Zod, posting to new API routes. A tiny React Context handles the Engineering page's "reveal services on click" interaction — the only piece of client state this phase needs, so no Zustand store is introduced yet.

**Tech Stack:** Next.js (App Router), Prisma, `react-hook-form` + `@hookform/resolvers/zod` + `zod` (already installed, Auth phase), `lucide-react` (already installed, Foundation phase). No new dependencies.

**Reference spec:** `docs/superpowers/specs/2026-12-01-public-marketing-pages-design.md`

---

### Task 1: Copy legacy image assets

**Files:**
- Create: `public/img/construction.jpg`, `public/img/design.jpg`, `public/img/engineers.jpg`, `public/img/logistics.jpg`, `public/img/tech.jpg`, `public/img/warehouse.jpg`

- [ ] **Step 1: Copy the files from the legacy app**

```bash
mkdir -p public/img
cp legacy/public/img/construction.jpg public/img/construction.jpg
cp legacy/public/img/design.jpg public/img/design.jpg
cp legacy/public/img/engineers.jpg public/img/engineers.jpg
cp legacy/public/img/logistics.jpg public/img/logistics.jpg
cp legacy/public/img/tech.jpg public/img/tech.jpg
cp legacy/public/img/warehouse.jpg public/img/warehouse.jpg
```

- [ ] **Step 2: Verify**

```bash
ls -la public/img/
```

Expected: all 6 files present, non-zero size.

- [ ] **Step 3: Commit**

```bash
git add public/img
git commit -m "Copy legacy marketing-page image assets"
```

---

### Task 2: Extend the Quote model with structured fields

**Files:**
- Modify: `prisma/schema.prisma`

- [ ] **Step 1: Add the missing fields to the `Quote` model**

Find the `Quote` model in `prisma/schema.prisma` and replace it with:

```prisma
model Quote {
  id        String   @id @default(cuid())
  name      String
  email     String   @default("")
  phone     String   @default("")
  company   String   @default("")
  service   String   @default("")
  province  String   @default("")
  timeline  String   @default("")
  details   String
  status    String   @default("new")
  createdAt DateTime @default(now())
}
```

(The Foundation schema only had `name`, `email`, `phone`, `details`, `status` — legacy's actual quote record also carries `company`, `service`, `province`, and `timeline` as distinct fields, which the already-written Admin Dashboard spec expects to display separately. `email` also changes from required to defaulted, matching the "email OR phone, not necessarily both" rule this phase's validation enforces.)

- [ ] **Step 2: Run the migration**

```bash
docker compose up -d --wait
npx prisma migrate dev --name quote_structured_fields
```

Expected: ends with "Your database is now in sync with your schema."

- [ ] **Step 3: Verify**

```bash
npx prisma validate
```

Expected: "The schema at prisma/schema.prisma is valid 🚀"

- [ ] **Step 4: Commit**

```bash
git add prisma
git commit -m "Add company/service/province/timeline fields to Quote model"
```

---

### Task 3: Settings DAL — site-wide content fields

**Files:**
- Modify: `lib/dal/settings.ts`

- [ ] **Step 1: Add `getSiteSettings` alongside the existing `getSettingsForHeader`**

Open `lib/dal/settings.ts` and add this new export (do not remove or change `getSettingsForHeader` or `HeaderSettings`):

```typescript
export type SiteSettings = {
  name: string;
  hero: string;
  tag: string;
  heroImg: string;
  about: string;
  email: string;
  phone: string;
  addr: string;
  hours: string;
};

export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  return {
    name: settings?.name ?? "Joneli Industries Inc.",
    hero: settings?.hero ?? "",
    tag: settings?.tag ?? "",
    heroImg: settings?.heroImg || "",
    about: settings?.about ?? "",
    email: settings?.email ?? "",
    phone: settings?.phone ?? "",
    addr: settings?.addr ?? "",
    hours: settings?.hours ?? "",
  };
});
```

(`cache` is already imported at the top of this file from Task 9 of the Foundation plan — reuse that import, don't add a second one.)

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
```

Expected: no output, exit 0.

- [ ] **Step 3: Commit**

```bash
git add lib/dal/settings.ts
git commit -m "Add getSiteSettings DAL function for marketing-page content"
```

---

### Task 4: Projects DAL

**Files:**
- Create: `lib/dal/projects.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { prisma } from "../prisma";

export type PublishedProject = {
  id: string;
  title: string;
  summary: string;
  image: string;
};

export async function getPublishedProjects(): Promise<PublishedProject[]> {
  const projects = await prisma.project.findMany({
    orderBy: { createdAt: "desc" },
  });
  return projects.map((project) => ({
    id: project.id,
    title: project.title,
    summary: project.summary,
    image: project.image,
  }));
}
```

(Legacy has no draft/published distinction for projects — every created project shows on the public portfolio immediately. This fetches every row, ignoring the `status` field, matching that behavior exactly.)

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
```

Expected: no output, exit 0.

- [ ] **Step 3: Commit**

```bash
git add lib/dal/projects.ts
git commit -m "Add getPublishedProjects DAL function"
```

---

### Task 5: Contact and quote form validation schemas

**Files:**
- Create: `lib/validations/contact.ts`
- Test: `lib/validations/contact.test.ts`

(This repo's validation schemas live under `lib/validations/`, not `lib/validations/` — follow that existing directory name.)

- [ ] **Step 1: Write the failing test**

```typescript
import { describe, expect, it } from "vitest";
import { messageSchema, quoteSchema } from "./contact";

describe("messageSchema", () => {
  it("accepts a valid message", () => {
    const result = messageSchema.safeParse({
      name: "Jane",
      email: "jane@example.com",
      body: "Hello there",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a missing body", () => {
    const result = messageSchema.safeParse({ name: "Jane", email: "jane@example.com", body: "" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email", () => {
    const result = messageSchema.safeParse({ name: "Jane", email: "not-an-email", body: "Hi" });
    expect(result.success).toBe(false);
  });

  it("defaults the honeypot field to an empty string when omitted", () => {
    const result = messageSchema.safeParse({ name: "Jane", email: "jane@example.com", body: "Hi" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.honeypot).toBe("");
    }
  });
});

describe("quoteSchema", () => {
  it("accepts a submission with only an email, no phone", () => {
    const result = quoteSchema.safeParse({
      name: "Jane",
      email: "jane@example.com",
      details: "Need a quote for valves",
    });
    expect(result.success).toBe(true);
  });

  it("accepts a submission with only a phone, no email", () => {
    const result = quoteSchema.safeParse({
      name: "Jane",
      phone: "+1 416 555 0134",
      details: "Need a quote for valves",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a submission with neither email nor phone", () => {
    const result = quoteSchema.safeParse({ name: "Jane", details: "Need a quote" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email only when an email was actually provided", () => {
    const result = quoteSchema.safeParse({
      name: "Jane",
      email: "not-an-email",
      details: "Need a quote",
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing details", () => {
    const result = quoteSchema.safeParse({ name: "Jane", email: "jane@example.com", details: "" });
    expect(result.success).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run lib/validations/contact.test.ts`
Expected: FAIL — `contact.ts` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

```typescript
import { z } from "zod";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const messageSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(150)
    .regex(EMAIL_RE, "Enter a valid email address"),
  body: z.string().trim().min(1),
  honeypot: z.string().optional().default(""),
});

export const quoteSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().toLowerCase().max(150).optional().default(""),
    phone: z.string().trim().max(40).optional().default(""),
    company: z.string().trim().max(120).optional().default(""),
    service: z.string().trim().max(80).optional().default(""),
    province: z.string().trim().max(2).optional().default(""),
    timeline: z.string().trim().max(60).optional().default(""),
    details: z.string().trim().min(1),
    honeypot: z.string().optional().default(""),
  })
  .refine((data) => data.email !== "" || data.phone !== "", {
    message: "Provide an email or phone number so we can reach you",
    path: ["email"],
  })
  .refine((data) => data.email === "" || EMAIL_RE.test(data.email), {
    message: "Enter a valid email address",
    path: ["email"],
  });
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run lib/validations/contact.test.ts`
Expected: PASS, 9 tests.

- [ ] **Step 5: Commit**

```bash
git add lib/validations/contact.ts lib/validations/contact.test.ts
git commit -m "Add contact message and quote request validation schemas"
```

---

### Task 6: Contact message API route

**Files:**
- Create: `app/api/messages/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { messageSchema } from "@/lib/validations/contact";
import { rateLimit } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/ip";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = rateLimit({ name: "public-form", ip, windowMs: 60_000, max: 20 });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = messageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Name, email and message are required" },
      { status: 400 }
    );
  }
  const { name, email, body: messageBody, honeypot } = parsed.data;

  if (honeypot) {
    return NextResponse.json({ ok: true });
  }

  await prisma.message.create({
    data: { name, email, message: messageBody, status: "new" },
  });

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Verify**

```bash
docker compose up -d --wait
npm run dev &
sleep 2
curl -s -X POST http://localhost:3000/api/messages -H "Content-Type: application/json" -d '{"name":"Jane","email":"jane@example.com","body":"Hello"}' -i
curl -s -X POST http://localhost:3000/api/messages -H "Content-Type: application/json" -d '{"name":"Bot","email":"bot@example.com","body":"spam","honeypot":"filled"}' -i
kill %1
```

Expected: both return `200 {"ok":true}`. Then confirm only the first was actually saved:

```bash
npx prisma studio &
sleep 2
```

Open the printed URL, check the `Message` table has exactly one row (Jane's), then stop the process with `Ctrl+C`.

- [ ] **Step 3: Commit**

```bash
git add app/api/messages
git commit -m "Add POST /api/messages"
```

---

### Task 7: Quote request API route

**Files:**
- Create: `app/api/quotes/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { quoteSchema } from "@/lib/validations/contact";
import { rateLimit } from "@/lib/security/rate-limit";
import { getClientIp } from "@/lib/security/ip";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = rateLimit({ name: "public-form", ip, windowMs: 60_000, max: 20 });
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = quoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Name, a contact and project details are required" },
      { status: 400 }
    );
  }
  const { name, email, phone, company, service, province, timeline, details, honeypot } =
    parsed.data;

  if (honeypot) {
    return NextResponse.json({ ok: true });
  }

  await prisma.quote.create({
    data: { name, email, phone, company, service, province, timeline, details, status: "new" },
  });

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Verify**

```bash
npm run dev &
sleep 2
curl -s -X POST http://localhost:3000/api/quotes -H "Content-Type: application/json" -d '{"name":"Jane","phone":"+1 416 555 0134","details":"Need valves"}' -i
curl -s -X POST http://localhost:3000/api/quotes -H "Content-Type: application/json" -d '{"name":"Jane","details":"Need valves"}' -i
kill %1
```

Expected: first call `200 {"ok":true}` (phone-only is valid); second call `400` (no email or phone provided).

- [ ] **Step 3: Commit**

```bash
git add app/api/quotes
git commit -m "Add POST /api/quotes"
```

---

### Task 8: Page-view tracking API route

**Files:**
- Create: `app/api/track/route.ts`

- [ ] **Step 1: Write the implementation**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const PATH_RE = /^[\w/-]+$/;
const MAX_TRACKED_PATHS = 200;

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const path = typeof body?.path === "string" ? body.path : "";

  if (!PATH_RE.test(path)) {
    return NextResponse.json({ ok: true });
  }

  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  const views = (settings?.views as Record<string, number> | null) ?? {};

  if (!(path in views) && Object.keys(views).length >= MAX_TRACKED_PATHS) {
    return NextResponse.json({ ok: true });
  }

  views[path] = (views[path] ?? 0) + 1;
  await prisma.settings.update({ where: { id: 1 }, data: { views } });

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: Verify**

```bash
npm run dev &
sleep 2
curl -s -X POST http://localhost:3000/api/track -H "Content-Type: application/json" -d '{"path":"home"}' -i
curl -s -X POST http://localhost:3000/api/track -H "Content-Type: application/json" -d '{"path":"home"}' -i
curl -s -X POST http://localhost:3000/api/track -H "Content-Type: application/json" -d '{"path":"../etc/passwd"}' -i
kill %1
```

Expected: both valid calls return `200 {"ok":true}`; the path-traversal-looking value also returns `200 {"ok":true}` (silently ignored, not an error) but is not recorded — confirm via `npx prisma studio`, the `Settings` row's `views` JSON should show `{"home": 2}` only.

- [ ] **Step 3: Commit**

```bash
git add app/api/track
git commit -m "Add POST /api/track for page-view counting"
```

---

### Task 9: Scroll-reveal component

**Files:**
- Create: `components/marketing/reveal.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
"use client";

import { useEffect, useRef, useState } from "react";

export function Reveal({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reads
      // browser-only capability flags that can't be known until after mount
      setVisible(true);
      return;
    }

    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`transition-all duration-700 ${
        visible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
      }`}
    >
      {children}
    </div>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors. If lint flags a `react-hooks/set-state-in-effect` error on a line other than the one already commented, apply the same narrowly-scoped `eslint-disable-next-line` pattern to that specific line instead (this exact situation came up in the Foundation phase's `ThemeToggle` component — same resolution applies here).

- [ ] **Step 3: Commit**

```bash
git add components/marketing/reveal.tsx
git commit -m "Add scroll-reveal-on-intersection wrapper component"
```

---

### Task 10: Hero component

**Files:**
- Create: `components/marketing/hero.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import Image from "next/image";

export function Hero({
  headline,
  tagline,
  size = "large",
  backgroundImage,
  actions,
}: {
  headline: React.ReactNode;
  tagline: string;
  size?: "large" | "small";
  backgroundImage: string;
  actions: React.ReactNode;
}) {
  return (
    <section
      className={`relative flex items-center justify-center overflow-hidden text-white ${
        size === "large" ? "min-h-[88vh]" : "min-h-[56vh]"
      }`}
    >
      <Image src={backgroundImage} alt="" fill priority className="object-cover" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/20 to-black/70" />
      <div className="relative z-10 mx-auto max-w-3xl px-4 text-center">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1 text-sm">
          <span className="h-2 w-2 animate-pulse rounded-full bg-jnl-accent" />
          Engineering · Distribution · Procurement
        </p>
        <h1 className="text-4xl font-bold sm:text-5xl">{headline}</h1>
        {tagline && <p className="mt-4 text-lg text-white/90">{tagline}</p>}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">{actions}</div>
      </div>
    </section>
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
git add components/marketing/hero.tsx
git commit -m "Add shared Hero component"
```

---

### Task 11: Home-page-only static sections

**Files:**
- Create: `components/marketing/stats-strip.tsx`
- Create: `components/marketing/divisions-section.tsx`
- Create: `components/marketing/cta-banner.tsx`

- [ ] **Step 1: Write `components/marketing/stats-strip.tsx`**

```tsx
const STATS = [
  { value: "15+", label: "Years experience" },
  { value: "200+", label: "Projects delivered" },
  { value: "50+", label: "Brands supplied" },
  { value: "24/7", label: "Support" },
];

export function StatsStrip() {
  return (
    <section className="bg-jnl-navy py-12 text-white">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 sm:grid-cols-4">
        {STATS.map((stat) => (
          <div key={stat.label} className="text-center">
            <p className="text-3xl font-bold text-jnl-accent sm:text-4xl">{stat.value}</p>
            <p className="mt-1 text-sm uppercase tracking-wide text-white/70">{stat.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Write `components/marketing/divisions-section.tsx`**

```tsx
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Reveal } from "./reveal";

const DIVISIONS = [
  {
    image: "/img/construction.jpg",
    tag: "01 — Engineering",
    title: "Project Engineering",
    description: "Design, installation, commissioning and project management.",
    href: "/engineering",
    cta: "Explore",
  },
  {
    image: "/img/warehouse.jpg",
    tag: "02 — Supply",
    title: "Distribution & Procurement",
    description: "An online shop of quality products at clear prices.",
    href: "/shop",
    cta: "Shop now",
  },
];

export function DivisionsSection() {
  return (
    <Reveal>
      <section className="mx-auto max-w-6xl px-4 py-16">
        <p className="text-sm font-semibold text-jnl-accent">What we do</p>
        <h2 className="mt-2 text-2xl font-semibold">Two divisions. One standard.</h2>
        <p className="mt-2 text-jnl-muted">Choose where you&apos;d like to start.</p>
        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          {DIVISIONS.map((division) => (
            <Link
              key={division.href}
              href={division.href}
              className="group relative block h-80 overflow-hidden rounded-lg"
            >
              <Image src={division.image} alt="" fill className="object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-black/10" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                <p className="text-sm text-white/80">{division.tag}</p>
                <h3 className="mt-1 text-xl font-semibold">{division.title}</h3>
                <p className="mt-1 text-sm text-white/80">{division.description}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium">
                  {division.cta}
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </Reveal>
  );
}
```

- [ ] **Step 3: Write `components/marketing/cta-banner.tsx`**

```tsx
import Image from "next/image";
import Link from "next/link";
import { Reveal } from "./reveal";

export function CtaBanner() {
  return (
    <Reveal>
      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="relative overflow-hidden rounded-[28px] px-6 py-16 text-center text-white sm:px-12">
          <Image src="/img/logistics.jpg" alt="" fill className="object-cover" />
          <div className="absolute inset-0 bg-jnl-navy/80" />
          <div className="relative z-10">
            <h2 className="text-2xl font-semibold sm:text-3xl">Ready to start your project?</h2>
            <p className="mt-3 text-white/80">
              Send us your scope and we&apos;ll respond with a written quotation.
            </p>
            <Link
              href="/engineering#quote"
              className="mt-6 inline-block rounded-md bg-jnl-accent px-6 py-3 font-medium"
            >
              Send a Quotation
            </Link>
          </div>
        </div>
      </section>
    </Reveal>
  );
}
```

- [ ] **Step 4: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 5: Commit**

```bash
git add components/marketing/stats-strip.tsx components/marketing/divisions-section.tsx components/marketing/cta-banner.tsx
git commit -m "Add Home-page stats strip, divisions tiles, and CTA banner"
```

---

### Task 12: About section component

**Files:**
- Create: `components/marketing/about-section.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import Image from "next/image";
import Link from "next/link";
import { Reveal } from "./reveal";

export function AboutSection({ about }: { about: string }) {
  return (
    <Reveal>
      <section className="mx-auto max-w-6xl px-4 py-16">
        <div className="grid gap-10 sm:grid-cols-[0.92fr_1.08fr] sm:items-center">
          <div>
            <p className="text-sm font-semibold text-jnl-accent">About us</p>
            <h2 className="mt-2 text-2xl font-semibold">
              Built on expertise. Driven by delivery.
            </h2>
            <p className="mt-4 text-jnl-muted">{about}</p>
            <Link
              href="/contact"
              className="mt-6 inline-block rounded-md border border-jnl-line px-5 py-2.5 font-medium"
            >
              Work with us
            </Link>
          </div>
          <div className="grid gap-4">
            <div className="relative h-60 w-full overflow-hidden rounded-lg">
              <Image
                src="/img/engineers.jpg"
                alt="Engineers reviewing plans on site"
                fill
                className="object-cover"
              />
            </div>
            <div className="relative h-60 w-full overflow-hidden rounded-lg">
              <Image
                src="/img/design.jpg"
                alt="Engineering design and coordination"
                fill
                className="object-cover"
              />
            </div>
          </div>
        </div>
      </section>
    </Reveal>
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
git add components/marketing/about-section.tsx
git commit -m "Add shared About section component"
```

---

### Task 13: Contact message form and section

**Files:**
- Create: `components/marketing/message-form.tsx`
- Create: `components/marketing/contact-section.tsx`

- [ ] **Step 1: Write `components/marketing/message-form.tsx`**

```tsx
"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { messageSchema } from "@/lib/validations/contact";
import { Button } from "@/components/ui/button";

type FormValues = z.infer<typeof messageSchema>;

export function MessageForm() {
  const [status, setStatus] = useState<"idle" | "sent" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<z.input<typeof messageSchema>, unknown, FormValues>({
    resolver: zodResolver(messageSchema),
  });

  async function onSubmit(values: FormValues) {
    setError(null);
    const res = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus("error");
      setError(data.error ?? "Something went wrong");
      return;
    }
    setStatus("sent");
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
      {status === "sent" && <p className="text-sm text-jnl-accent">Message sent. Thank you!</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Sending..." : "Send message"}
      </Button>
    </form>
  );
}
```

(Uses the same `useForm<Input, unknown, Output>` generic pattern established in the Auth phase for schemas with `.optional().default(...)` fields, where zod's input and output types diverge.)

- [ ] **Step 2: Write `components/marketing/contact-section.tsx`**

```tsx
import { Mail, Phone, MapPin, Clock } from "lucide-react";
import { MessageForm } from "./message-form";

export function ContactSection({
  heading,
  email,
  phone,
  addr,
  hours,
}: {
  heading: string;
  email: string;
  phone: string;
  addr: string;
  hours: string;
}) {
  return (
    <section id="contact" className="mx-auto max-w-6xl px-4 py-16">
      <p className="text-sm font-semibold text-jnl-accent">Get in touch</p>
      <h2 className="mt-2 text-2xl font-semibold">{heading}</h2>
      <p className="mt-2 text-jnl-muted">Tell us what you need and we&apos;ll respond promptly.</p>
      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <div className="rounded-lg border border-jnl-line p-6">
          <h3 className="font-semibold">Reach us</h3>
          <ul className="mt-4 space-y-3 text-sm text-jnl-muted">
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4" /> {email}
            </li>
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4" /> {phone}
            </li>
            <li className="flex items-center gap-2">
              <MapPin className="h-4 w-4" /> {addr}
            </li>
            <li className="flex items-center gap-2">
              <Clock className="h-4 w-4" /> {hours}
            </li>
          </ul>
        </div>
        <div className="rounded-lg border border-jnl-line p-6">
          <MessageForm />
        </div>
      </div>
    </section>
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
git add components/marketing/message-form.tsx components/marketing/contact-section.tsx
git commit -m "Add contact message form and shared contact section"
```

---

### Task 14: Engineering "explore services" reveal interaction

**Files:**
- Create: `components/marketing/services-visibility.tsx`
- Create: `components/marketing/explore-services-button.tsx`
- Create: `components/marketing/services-section.tsx`

- [ ] **Step 1: Write `components/marketing/services-visibility.tsx`**

```tsx
"use client";

import { createContext, useContext, useState } from "react";

type ServicesVisibility = { visible: boolean; show: () => void };

const ServicesVisibilityContext = createContext<ServicesVisibility | null>(null);

export function ServicesVisibilityProvider({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);
  return (
    <ServicesVisibilityContext.Provider value={{ visible, show: () => setVisible(true) }}>
      {children}
    </ServicesVisibilityContext.Provider>
  );
}

export function useServicesVisibility(): ServicesVisibility {
  const ctx = useContext(ServicesVisibilityContext);
  if (!ctx) {
    throw new Error("useServicesVisibility must be used within ServicesVisibilityProvider");
  }
  return ctx;
}
```

- [ ] **Step 2: Write `components/marketing/explore-services-button.tsx`**

```tsx
"use client";

import { Button } from "@/components/ui/button";
import { useServicesVisibility } from "./services-visibility";

export function ExploreServicesButton() {
  const { show } = useServicesVisibility();
  return (
    <Button type="button" variant="outline" onClick={show}>
      Explore our services
    </Button>
  );
}
```

- [ ] **Step 3: Write `components/marketing/services-section.tsx`**

```tsx
"use client";

import { Ruler, Settings as SettingsIcon, ClipboardList, Wrench } from "lucide-react";
import { useServicesVisibility } from "./services-visibility";

const SERVICES = [
  {
    Icon: Ruler,
    title: "Design & Consulting",
    description: "Feasibility, detailed design and technical studies.",
  },
  {
    Icon: SettingsIcon,
    title: "Installation & Commissioning",
    description: "Mechanical, electrical and process installation.",
  },
  {
    Icon: ClipboardList,
    title: "Project Management",
    description: "Planning, cost control and site supervision.",
  },
  { Icon: Wrench, title: "Maintenance", description: "Scheduled and emergency maintenance support." },
];

export function ServicesSection() {
  const { visible } = useServicesVisibility();
  if (!visible) return null;

  return (
    <section id="svc" className="mx-auto max-w-6xl px-4 py-16">
      <p className="text-sm font-semibold text-jnl-accent">Services</p>
      <h2 className="mt-2 text-2xl font-semibold">What we deliver</h2>
      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        {SERVICES.map((service) => (
          <div key={service.title} className="rounded-lg border border-jnl-line p-6">
            <service.Icon className="h-6 w-6 text-jnl-accent" />
            <h3 className="mt-3 font-semibold">{service.title}</h3>
            <p className="mt-2 text-sm text-jnl-muted">{service.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 4: Verify**

```bash
npx tsc --noEmit
npm run lint
```

Expected: both exit 0 with no errors.

- [ ] **Step 5: Commit**

```bash
git add components/marketing/services-visibility.tsx components/marketing/explore-services-button.tsx components/marketing/services-section.tsx
git commit -m "Add Engineering page's explore-services reveal interaction"
```

---

### Task 15: Quote request form

**Files:**
- Create: `components/marketing/quote-form.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { quoteSchema } from "@/lib/validations/contact";
import { Button } from "@/components/ui/button";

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
  const [status, setStatus] = useState<"idle" | "sent" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<z.input<typeof quoteSchema>, unknown, FormValues>({
    resolver: zodResolver(quoteSchema),
  });

  async function onSubmit(values: FormValues) {
    setError(null);
    const res = await fetch("/api/quotes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus("error");
      setError(data.error ?? "Something went wrong");
      return;
    }
    setStatus("sent");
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
        {status === "sent" && <p className="text-sm text-jnl-accent">Quotation request sent</p>}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Sending..." : "Send a Quotation"}
        </Button>
      </form>
    </section>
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
git add components/marketing/quote-form.tsx
git commit -m "Add quote request form"
```

---

### Task 16: Portfolio section component

**Files:**
- Create: `components/marketing/portfolio-section.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import Image from "next/image";
import type { PublishedProject } from "@/lib/dal/projects";
import { Reveal } from "./reveal";

const FALLBACK_PROJECTS: PublishedProject[] = [
  {
    id: "fallback-1",
    title: "Design & Construct",
    summary: "Feasibility, detailed design and full turnkey execution.",
    image: "/img/construction.jpg",
  },
  {
    id: "fallback-2",
    title: "Site Supervision & Commissioning",
    summary: "Safety-first delivery with qualified engineers on site.",
    image: "/img/engineers.jpg",
  },
  {
    id: "fallback-3",
    title: "Procurement & Logistics",
    summary: "Global sourcing, expediting and delivery to site.",
    image: "/img/logistics.jpg",
  },
];

export function PortfolioSection({ projects }: { projects: PublishedProject[] }) {
  const items = projects.length > 0 ? projects : FALLBACK_PROJECTS;

  return (
    <Reveal>
      <section className="mx-auto max-w-6xl px-4 py-16">
        <p className="text-sm font-semibold text-jnl-accent">Portfolio</p>
        <h2 className="mt-2 text-2xl font-semibold">Selected projects</h2>
        <div className="mt-8 grid gap-6 sm:grid-cols-3">
          {items.map((project) => (
            <div key={project.id} className="overflow-hidden rounded-lg border border-jnl-line">
              <div className="relative h-48 w-full">
                <Image src={project.image} alt="" fill className="object-cover" />
              </div>
              <div className="p-4">
                <p className="font-semibold">{project.title}</p>
                <p className="mt-1 text-sm text-jnl-muted">{project.summary}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </Reveal>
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
git add components/marketing/portfolio-section.tsx
git commit -m "Add portfolio section component with placeholder fallback"
```

---

### Task 17: Page-view tracker and root layout wiring

**Files:**
- Create: `components/page-view-tracker.tsx`
- Modify: `app/layout.tsx`

- [ ] **Step 1: Write `components/page-view-tracker.tsx`**

```tsx
"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function PageViewTracker() {
  const pathname = usePathname();

  useEffect(() => {
    const path = pathname === "/" ? "home" : pathname.replace(/^\//, "");
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    }).catch(() => {});
  }, [pathname]);

  return null;
}
```

- [ ] **Step 2: Mount it in `app/layout.tsx`**

Open `app/layout.tsx`. Add the import:

```tsx
import { PageViewTracker } from "@/components/page-view-tracker";
```

And add `<PageViewTracker />` as the first child inside `<body>`, immediately before `<Header />` (it renders nothing visible, so exact position doesn't affect layout — this placement just keeps it visually grouped with the other always-mounted root elements).

- [ ] **Step 3: Verify**

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all three succeed with no errors.

- [ ] **Step 4: Commit**

```bash
git add components/page-view-tracker.tsx app/layout.tsx
git commit -m "Add page-view tracker mounted in the root layout"
```

---

### Task 18: Home page

**Files:**
- Modify: `app/page.tsx`

- [ ] **Step 1: Replace the placeholder Home page**

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { getSiteSettings } from "@/lib/dal/settings";
import { Hero } from "@/components/marketing/hero";
import { StatsStrip } from "@/components/marketing/stats-strip";
import { AboutSection } from "@/components/marketing/about-section";
import { DivisionsSection } from "@/components/marketing/divisions-section";
import { CtaBanner } from "@/components/marketing/cta-banner";
import { ContactSection } from "@/components/marketing/contact-section";

export const metadata: Metadata = {
  title: "Joneli Industries Inc. | Engineering, Distribution & Procurement",
  description:
    "Project engineering, distribution and procurement. Shop industrial supply online with tracked Canadian delivery.",
};

export default async function Home() {
  const settings = await getSiteSettings();

  return (
    <>
      <Hero
        headline={settings.hero}
        tagline={settings.tag}
        size="large"
        backgroundImage={settings.heroImg || "/img/tech.jpg"}
        actions={
          <>
            <Link
              href="/engineering"
              className="rounded-md bg-jnl-accent px-5 py-2.5 font-medium text-white"
            >
              Project Engineering
            </Link>
            <Link
              href="/shop"
              className="rounded-md border border-white px-5 py-2.5 font-medium"
            >
              Visit the Shop
            </Link>
          </>
        }
      />
      <StatsStrip />
      <AboutSection about={settings.about} />
      <DivisionsSection />
      <CtaBanner />
      <ContactSection
        heading="Contact us"
        email={settings.email}
        phone={settings.phone}
        addr={settings.addr}
        hours={settings.hours}
      />
    </>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npm run build
npm run dev &
sleep 2
curl -s http://localhost:3000 | grep -o 'Built on expertise'
curl -s http://localhost:3000 | grep -o 'Two divisions'
curl -s http://localhost:3000 | grep -o 'Ready to start your project'
curl -s http://localhost:3000 | grep -o 'Send a message'
kill %1
```

Expected: build succeeds; all four greps find their text, confirming hero, about, divisions, CTA, and contact sections all render.

- [ ] **Step 3: Commit**

```bash
git add app/page.tsx
git commit -m "Build the full Home page"
```

---

### Task 19: About page

**Files:**
- Create: `app/about/page.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { getSiteSettings } from "@/lib/dal/settings";
import { Hero } from "@/components/marketing/hero";
import { AboutSection } from "@/components/marketing/about-section";

export const metadata: Metadata = {
  title: "About | Joneli Industries Inc.",
};

export default async function AboutPage() {
  const settings = await getSiteSettings();

  return (
    <>
      <Hero
        headline={settings.hero}
        tagline={settings.tag}
        size="small"
        backgroundImage={settings.heroImg || "/img/construction.jpg"}
        actions={
          <Link
            href="/contact"
            className="rounded-md bg-jnl-accent px-5 py-2.5 font-medium text-white"
          >
            Talk to us
          </Link>
        }
      />
      <AboutSection about={settings.about} />
    </>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npm run build
npm run dev &
sleep 2
curl -s http://localhost:3000/about | grep -o 'Talk to us'
curl -s http://localhost:3000/about | grep -o 'Built on expertise'
kill %1
```

Expected: build succeeds; both greps find their text.

- [ ] **Step 3: Commit**

```bash
git add app/about
git commit -m "Add About page"
```

---

### Task 20: Project Engineering page

**Files:**
- Create: `app/engineering/page.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { getSiteSettings } from "@/lib/dal/settings";
import { getPublishedProjects } from "@/lib/dal/projects";
import { Hero } from "@/components/marketing/hero";
import { ServicesVisibilityProvider } from "@/components/marketing/services-visibility";
import { ExploreServicesButton } from "@/components/marketing/explore-services-button";
import { ServicesSection } from "@/components/marketing/services-section";
import { PortfolioSection } from "@/components/marketing/portfolio-section";
import { QuoteForm } from "@/components/marketing/quote-form";
import { ContactSection } from "@/components/marketing/contact-section";

export const metadata: Metadata = {
  title: "Project Engineering | Joneli Industries Inc.",
};

export default async function EngineeringPage() {
  const [settings, projects] = await Promise.all([getSiteSettings(), getPublishedProjects()]);

  return (
    <ServicesVisibilityProvider>
      <Hero
        headline={
          <>
            Project <em className="text-jnl-accent">Engineering</em>
          </>
        }
        tagline="From concept to commissioning, delivered safely, on time and on budget."
        size="small"
        backgroundImage={settings.heroImg || "/img/engineers.jpg"}
        actions={
          <>
            <ExploreServicesButton />
            <Link
              href="#quote"
              className="rounded-md border border-white px-5 py-2.5 font-medium"
            >
              Send a Quotation
            </Link>
          </>
        }
      />
      <ServicesSection />
      <PortfolioSection projects={projects} />
      <QuoteForm />
      <ContactSection
        heading="Talk to our engineers"
        email={settings.email}
        phone={settings.phone}
        addr={settings.addr}
        hours={settings.hours}
      />
    </ServicesVisibilityProvider>
  );
}
```

- [ ] **Step 2: Verify**

```bash
npm run build
npm run dev &
sleep 2
curl -s http://localhost:3000/engineering | grep -o 'Tell us about your project'
curl -s http://localhost:3000/engineering | grep -o 'Selected projects'
curl -s http://localhost:3000/engineering | grep -o 'Procurement &amp; Logistics'
curl -s http://localhost:3000/engineering | grep -o 'Explore our services'
kill %1
```

Expected: build succeeds; all greps find their text (the "Procurement & Logistics" match confirms the fallback portfolio renders since no real `Project` rows exist yet).

- [ ] **Step 3: Commit**

```bash
git add app/engineering
git commit -m "Add Project Engineering page"
```

---

### Task 21: Contact page

**Files:**
- Create: `app/contact/page.tsx`

- [ ] **Step 1: Write the implementation**

```tsx
import type { Metadata } from "next";
import { getSiteSettings } from "@/lib/dal/settings";
import { ContactSection } from "@/components/marketing/contact-section";

export const metadata: Metadata = {
  title: "Contact | Joneli Industries Inc.",
};

export default async function ContactPage() {
  const settings = await getSiteSettings();

  return (
    <ContactSection
      heading="Contact us"
      email={settings.email}
      phone={settings.phone}
      addr={settings.addr}
      hours={settings.hours}
    />
  );
}
```

- [ ] **Step 2: Verify**

```bash
npm run build
npm run dev &
sleep 2
curl -s http://localhost:3000/contact | grep -o 'Contact us'
curl -s http://localhost:3000/contact | grep -o 'Send a message'
kill %1
```

Expected: build succeeds; both greps find their text.

- [ ] **Step 3: Commit**

```bash
git add app/contact
git commit -m "Add dedicated Contact page"
```

---

### Task 22: Final verification against the spec

No new files — this task re-verifies everything built in Tasks 1–21 together, end to end.

- [ ] **Step 1: Full suite**

```bash
npx vitest run
npx tsc --noEmit
npm run lint
npm run build
```

Expected: all four succeed with no errors.

- [ ] **Step 2: Verify the honeypot-id fix (the bug this phase was explicitly fixing)**

```bash
npm run dev &
sleep 2
curl -s http://localhost:3000/engineering -o /tmp/engineering.html
grep -o 'name="honeypot"' /tmp/engineering.html | wc -l
kill %1
```

Expected: the count is **2** — one for the quote form's honeypot, one for the contact-message form's honeypot, both present on the same page with distinct React-managed field registrations (not a shared DOM `id`, unlike legacy's bug where both forms used the literal id `mw`). Confirms the collision legacy had cannot recur here, since React Hook Form's `register()` scopes each field to its own form instance rather than relying on a global DOM id lookup.

- [ ] **Step 3: Verify page-view tracking actually records a hit end-to-end**

```bash
docker compose up -d --wait
npm run dev &
sleep 2
curl -s http://localhost:3000/about > /dev/null
sleep 1
kill %1
node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.settings.findUnique({ where: { id: 1 } }).then((s) => {
  console.log('views:', JSON.stringify(s.views));
  return prisma.\$disconnect();
});
"
```

Expected: a plain `curl` to `/about` doesn't execute client-side JS, so this specifically checks the API route works when called directly — re-run with the actual `PageViewTracker`'s request shape:

```bash
npm run dev &
sleep 2
curl -s -X POST http://localhost:3000/api/track -H "Content-Type: application/json" -d '{"path":"about"}' -i
kill %1
node -e "
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.settings.findUnique({ where: { id: 1 } }).then((s) => {
  console.log('views:', JSON.stringify(s.views));
  return prisma.\$disconnect();
});
"
```

Expected: the printed `views` JSON includes an `"about"` key with a count ≥ 1.

- [ ] **Step 4: Confirm every spec requirement has a corresponding implementation**

Re-read `docs/superpowers/specs/2026-12-01-public-marketing-pages-design.md` section by section:
- ✅ Home, About, Engineering, Contact routes — Tasks 18–21.
- ✅ Contact as a real dedicated route (fixed from legacy) — Task 21.
- ✅ Honeypot-id collision fix — Task 13 (message form), Task 15 (quote form), each with React-scoped field registration instead of a shared global DOM id; verified in Step 2 above.
- ✅ Hero (data-driven Home/About, hardcoded Engineering) — Task 10, consumed in Tasks 18–20.
- ✅ Stats strip, divisions tiles, CTA banner (hardcoded) — Task 11.
- ✅ About section (shared, data-driven) — Task 12.
- ✅ Services section (hardcoded, hidden-by-default reveal) — Task 14.
- ✅ Portfolio section with real-projects-or-fallback — Task 16.
- ✅ Quote form (name + email-OR-phone + details required; service/province/timeline) — Task 15.
- ✅ Contact message form (name + email + body required, honeypot) — Task 13.
- ✅ `POST /api/messages`, `POST /api/quotes` — Tasks 6, 7.
- ✅ Page-view tracking (`POST /api/track`, written into `Settings.views`) — Task 8, mounted via Task 17.
- ✅ `lib/dal/projects.ts` — Task 4.
- ✅ Scroll-reveal animation with `prefers-reduced-motion` fallback — Task 9.
- ✅ Legacy image assets copied — Task 1.
- ✅ Quote schema gap fix (`company`/`service`/`province`/`timeline` columns) — Task 2.

No gaps found.

No commit for this task — it only confirms prior commits are correct. If any check fails, go back to the relevant task and fix it before considering this phase complete.
