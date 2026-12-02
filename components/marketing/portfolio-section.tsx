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