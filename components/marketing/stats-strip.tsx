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