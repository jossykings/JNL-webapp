"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ProductForm, type AdminProduct } from "@/components/admin/product-form";
import { showError, showSuccess } from "@/lib/toast";

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [showForm, setShowForm] = useState(false);

  async function load() {
    const res = await fetch("/api/admin/products");
    const data = await res.json();
    setProducts(data.products ?? []);
  }

  useEffect(() => {
    // Fetches the product list from the server on mount -- there's nothing
    // to derive locally, this is synchronizing with an external system.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  async function handleDelete(id: string) {
    const res = await fetch(`/api/admin/products/${id}`, { method: "DELETE" });
    if (!res.ok) {
      showError("Could not delete this product");
      return;
    }
    showSuccess("Product deleted");
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between">
        <h2 className="text-lg font-semibold">Products</h2>
        <Button
          type="button"
          onClick={() => {
            setEditing(null);
            setShowForm(true);
          }}
        >
          New product
        </Button>
      </div>

      {showForm && (
        <ProductForm
          product={editing}
          onSaved={() => {
            setShowForm(false);
            load();
          }}
          onCancel={() => setShowForm(false)}
        />
      )}

      <div className="overflow-x-auto rounded-lg border border-jnl-line">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-jnl-line text-left text-jnl-muted">
              <th className="p-3">Name</th>
              <th className="p-3">SKU</th>
              <th className="p-3">Price</th>
              <th className="p-3">Stock</th>
              <th className="p-3">Active</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-b border-jnl-line last:border-0">
                <td className="p-3">{p.name}</td>
                <td className="p-3 font-mono">{p.sku}</td>
                <td className="p-3">${(p.priceCents / 100).toFixed(2)}</td>
                <td className="p-3">{p.stock}</td>
                <td className="p-3">{p.active ? "Yes" : "No"}</td>
                <td className="p-3">
                  <button
                    type="button"
                    className="mr-3 text-jnl-accent"
                    onClick={() => {
                      setEditing(p);
                      setShowForm(true);
                    }}
                  >
                    Edit
                  </button>
                  <button type="button" className="text-destructive" onClick={() => handleDelete(p.id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}