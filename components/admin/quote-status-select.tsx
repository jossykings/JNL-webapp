"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { showError, showSuccess } from "@/lib/toast";

const STATUSES = ["new", "contacted", "won", "closed"] as const;

export function QuoteStatusSelect({ quoteId, status }: { quoteId: string; status: string }) {
  const router = useRouter();
  const [value, setValue] = useState(status);

  async function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value;
    setValue(next);
    const res = await fetch(`/api/admin/quotes/${quoteId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    if (!res.ok) {
      setValue(status);
      showError("Could not update status");
      return;
    }
    showSuccess("Quote status updated");
    router.refresh();
  }

  return (
    <select
      value={value}
      onChange={handleChange}
      className="rounded-md border border-jnl-line px-2 py-1 text-sm capitalize"
    >
      {STATUSES.map((s) => (
        <option key={s} value={s}>
          {s}
        </option>
      ))}
    </select>
  );
}