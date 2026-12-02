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