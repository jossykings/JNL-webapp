"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Slide = { img: string; title: string; text: string };

const FALLBACK_SLIDE: Slide = {
  img: "/img/warehouse.jpg",
  title: "Industrial supply, ready to ship",
  text: "Valves, safety gear and electrical stock held in inventory.",
};

export function ShopHero({ slides }: { slides: Slide[] }) {
  const items = slides.length > 0 ? slides : [FALLBACK_SLIDE];
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (items.length <= 1 || paused) return;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;
    const interval = setInterval(() => {
      setIndex((current) => (current + 1) % items.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [items.length, paused]);

  function go(delta: number) {
    setIndex((current) => (current + delta + items.length) % items.length);
  }

  const slide = items[index];

  return (
    <section
      className="relative flex min-h-[70vh] items-center justify-center overflow-hidden text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(event) => {
        touchStartX.current = event.touches[0].clientX;
      }}
      onTouchEnd={(event) => {
        if (touchStartX.current === null) return;
        const delta = event.changedTouches[0].clientX - touchStartX.current;
        if (Math.abs(delta) > 40) go(delta > 0 ? -1 : 1);
        touchStartX.current = null;
      }}
    >
      <Image src={slide.img} alt="" fill priority className="object-cover" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/20 to-black/70" />
      <div className="relative z-10 mx-auto max-w-2xl px-4 text-center">
        <p className="mb-4 inline-flex rounded-full bg-white/10 px-4 py-1 text-sm">
          JNL Shop · Canada
        </p>
        <h1 className="text-4xl font-bold sm:text-5xl">
          JNL <em className="text-jnl-accent">SHOP</em>
        </h1>
        <h2 className="mt-4 text-lg font-medium">{slide.title}</h2>
        <p className="mt-2 text-white/90">{slide.text}</p>
        <Link
          href="#shop-grid"
          className="mt-6 inline-block rounded-md bg-jnl-accent px-5 py-2.5 font-medium"
        >
          Browse products
        </Link>
      </div>
      {items.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => go(-1)}
            className="absolute left-4 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => go(1)}
            className="absolute right-4 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 gap-2">
            {items.map((_, slideIndex) => (
              <button
                key={slideIndex}
                type="button"
                aria-label={`Go to slide ${slideIndex + 1}`}
                aria-pressed={slideIndex === index}
                onClick={() => setIndex(slideIndex)}
                className={`h-2 w-2 rounded-full ${
                  slideIndex === index ? "bg-jnl-accent" : "bg-white/40"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}