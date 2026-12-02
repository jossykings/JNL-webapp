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