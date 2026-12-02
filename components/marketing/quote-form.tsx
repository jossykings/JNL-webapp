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