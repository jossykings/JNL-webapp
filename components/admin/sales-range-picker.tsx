"use client";

import { useRouter, useSearchParams } from "next/navigation";

const CHIPS = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
  { key: "180d", label: "180 days" },
  { key: "365d", label: "365 days" },
  { key: "all", label: "All time" },
];

export function SalesRangePicker({ activeRange }: { activeRange: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function setRange(key: string) {
    const params = new URLSearchParams(searchParams);
    params.delete("from");
    params.delete("to");
    if (key === "all") {
      params.delete("range");
    } else {
      params.set("range", key);
    }
    router.push(`/admin/sales?${params.toString()}`);
  }

  return (
    <div className="flex flex-wrap gap-2">
      {CHIPS.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={() => setRange(chip.key)}
          className={`rounded-full px-3 py-1 text-sm ${
            activeRange === chip.key
              ? "bg-jnl-accent text-white"
              : "border border-jnl-line text-jnl-muted hover:text-jnl-navy"
          }`}
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}