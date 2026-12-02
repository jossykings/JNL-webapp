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