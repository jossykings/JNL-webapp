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