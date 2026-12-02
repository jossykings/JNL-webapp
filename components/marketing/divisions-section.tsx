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