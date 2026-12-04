"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

const STATUSES = ["unfulfilled", "processing", "shipped", "out_for_delivery", "delivered", "cancelled"];

export function FulfillmentForm({
  orderId,
  currentStatus,
}: {
  orderId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [to, setTo] = useState(currentStatus);
  const [carrier, setCarrier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    const res = await fetch(`/api/admin/orders/${orderId}/fulfillment`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fulfillmentStatus: to, carrier, trackingNumber, trackingUrl, note }),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not update fulfillment");
      return;
    }
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-jnl-line p-4">
      <h3 className="font-semibold">Update fulfillment</h3>
      <select
        value={to}
        onChange={(e) => setTo(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm capitalize"
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {s.replace(/_/g, " ")}
          </option>
        ))}
      </select>
      <div className="grid grid-cols-2 gap-2">
        <input
          placeholder="Carrier"
          value={carrier}
          onChange={(e) => setCarrier(e.target.value)}
          className="rounded-md border border-jnl-line px-3 py-2 text-sm"
        />
        <input
          placeholder="Tracking number"
          value={trackingNumber}
          onChange={(e) => setTrackingNumber(e.target.value)}
          className="rounded-md border border-jnl-line px-3 py-2 text-sm"
        />
      </div>
      <input
        placeholder="Tracking URL (https://...)"
        value={trackingUrl}
        onChange={(e) => setTrackingUrl(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <input
        placeholder="Note (optional)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSaving} size="sm">
        {isSaving ? "Saving..." : "Update"}
      </Button>
    </form>
  );
}