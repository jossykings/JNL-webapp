"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

export function OrdersFilterBar() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(searchParams.get("q") ?? "");

  function apply(overrides: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(overrides)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    router.push(`/admin/orders?${params.toString()}`);
  }

  return (
    <div className="flex flex-wrap gap-3">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && apply({ q })}
        placeholder="Search number, name, email, phone..."
        className="w-64 rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <select
        defaultValue={searchParams.get("paymentStatus") ?? ""}
        onChange={(e) => apply({ paymentStatus: e.target.value || null })}
        className="rounded-md border border-jnl-line px-3 py-2 text-sm"
      >
        <option value="">Any payment status</option>
        <option value="requires_payment">Awaiting payment</option>
        <option value="processing">Processing</option>
        <option value="paid">Paid</option>
        <option value="failed">Failed</option>
        <option value="cancelled">Cancelled</option>
      </select>
      <select
        defaultValue={searchParams.get("fulfillmentStatus") ?? ""}
        onChange={(e) => apply({ fulfillmentStatus: e.target.value || null })}
        className="rounded-md border border-jnl-line px-3 py-2 text-sm"
      >
        <option value="">Any fulfillment status</option>
        <option value="unfulfilled">Not fulfilled</option>
        <option value="processing">Preparing</option>
        <option value="shipped">Shipped</option>
        <option value="out_for_delivery">Out for delivery</option>
        <option value="delivered">Delivered</option>
        <option value="cancelled">Cancelled</option>
      </select>
    </div>
  );
}