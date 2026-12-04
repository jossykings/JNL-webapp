"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function TrackingForm({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    const res = await fetch(`/api/admin/orders/${orderId}/tracking`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, description, location }),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not add this tracking event");
      return;
    }
    setDescription("");
    setLocation("");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border border-jnl-line p-4">
      <h3 className="font-semibold">Add tracking event</h3>
      <input
        placeholder="Status (e.g. in_transit)"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <input
        placeholder="Description"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      <input
        placeholder="Location (optional)"
        value={location}
        onChange={(e) => setLocation(e.target.value)}
        className="w-full rounded-md border border-jnl-line px-3 py-2 text-sm"
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSaving} size="sm">
        {isSaving ? "Adding..." : "Add event"}
      </Button>
    </form>
  );
}