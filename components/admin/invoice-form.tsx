"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type Customer = { id: string; name: string; email: string };
type LineItem = { description: string; qty: number; unitCents: number };

export function InvoiceForm({ onCreated, onCancel }: { onCreated: () => void; onCancel: () => void }) {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [userId, setUserId] = useState("");
  const [items, setItems] = useState<LineItem[]>([{ description: "", qty: 1, unitCents: 0 }]);
  const [taxProvince, setTaxProvince] = useState("");
  const [shippingCents, setShippingCents] = useState(0);
  const [paymentStatus, setPaymentStatus] = useState<"unpaid" | "paid">("unpaid");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/customers/options")
      .then((res) => res.json())
      .then((data) => setCustomers(data.customers ?? []));
  }, []);

  function updateItem(index: number, patch: Partial<LineItem>) {
    setItems((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    const res = await fetch("/api/admin/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, items, taxProvince, shippingCents, paymentStatus, notes }),
    });
    const data = await res.json().catch(() => null);
    setIsSaving(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not create the invoice");
      return;
    }
    router.refresh();
    onCreated();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-jnl-line p-6">
      <label className="block text-sm">
        Customer
        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          required
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        >
          <option value="">Select a customer</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.email})
            </option>
          ))}
        </select>
      </label>

      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="grid grid-cols-[1fr_80px_100px] gap-2">
            <input
              placeholder="Description"
              value={item.description}
              onChange={(e) => updateItem(i, { description: e.target.value })}
              className="rounded-md border border-jnl-line px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={1}
              value={item.qty}
              onChange={(e) => updateItem(i, { qty: Number(e.target.value) })}
              className="rounded-md border border-jnl-line px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={0}
              step="0.01"
              placeholder="Unit $"
              value={item.unitCents / 100}
              onChange={(e) => updateItem(i, { unitCents: Math.round(Number(e.target.value) * 100) })}
              className="rounded-md border border-jnl-line px-3 py-2 text-sm"
            />
          </div>
        ))}
        <button
          type="button"
          onClick={() => setItems((current) => [...current, { description: "", qty: 1, unitCents: 0 }])}
          className="text-sm font-medium text-jnl-accent"
        >
          + Add line item
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <label className="block text-sm">
          Tax province
          <input
            value={taxProvince}
            onChange={(e) => setTaxProvince(e.target.value.toUpperCase())}
            maxLength={2}
            placeholder="ON"
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Shipping ($)
          <input
            type="number"
            min={0}
            step="0.01"
            value={shippingCents / 100}
            onChange={(e) => setShippingCents(Math.round(Number(e.target.value) * 100))}
            className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
          />
        </label>
      </div>

      <label className="block text-sm">
        Payment status
        <select
          value={paymentStatus}
          onChange={(e) => setPaymentStatus(e.target.value as "unpaid" | "paid")}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        >
          <option value="unpaid">Unpaid</option>
          <option value="paid">Paid (manual marker, not a real payment)</option>
        </select>
      </label>

      <label className="block text-sm">
        Notes
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={800}
          rows={3}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        />
      </label>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex gap-3">
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Creating..." : "Create invoice"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}