"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { InvoiceForm } from "@/components/admin/invoice-form";

type Invoice = {
  id: string;
  number: string;
  type: string;
  date: string;
  orderNumber: string;
  totalCents: number;
  paymentStatus: string;
};

export default function AdminInvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [showForm, setShowForm] = useState(false);

  async function load() {
    const res = await fetch("/api/admin/invoices");
    const data = await res.json();
    setInvoices(data.invoices ?? []);
  }

  useEffect(() => {
    // Fetches the invoice list from the server on mount -- there's nothing
    // to derive locally, this is synchronizing with an external system.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex justify-between">
        <h2 className="text-lg font-semibold">Invoices</h2>
        <Button type="button" onClick={() => setShowForm(true)}>
          New invoice
        </Button>
      </div>

      {showForm && (
        <InvoiceForm
          onCreated={() => {
            setShowForm(false);
            load();
          }}
          onCancel={() => setShowForm(false)}
        />
      )}

      {invoices.length === 0 ? (
        <div className="rounded-lg border border-jnl-line p-12 text-center">
          <p className="text-lg font-semibold">No invoices yet</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-jnl-line">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-jnl-line text-left text-jnl-muted">
                <th className="p-3">Number</th>
                <th className="p-3">Type</th>
                <th className="p-3">Date</th>
                <th className="p-3">Order</th>
                <th className="p-3">Total</th>
                <th className="p-3">Status</th>
                <th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id} className="border-b border-jnl-line last:border-0">
                  <td className="p-3 font-mono">{inv.number}</td>
                  <td className="p-3 capitalize">{inv.type.replace("_", " ")}</td>
                  <td className="p-3">{new Date(inv.date).toLocaleDateString("en-CA")}</td>
                  <td className="p-3">{inv.orderNumber || "—"}</td>
                  <td className="p-3">${(inv.totalCents / 100).toFixed(2)}</td>
                  <td className="p-3 capitalize">{inv.paymentStatus}</td>
                  <td className="p-3">
                    <a
                      href={`/api/admin/invoices/${inv.id}/pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-jnl-accent"
                    >
                      PDF
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}