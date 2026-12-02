"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { ProductCard } from "./product-card";
import type { ActiveProduct } from "@/lib/dal/products";

export function ShopGrid({
  products,
  lowStockThreshold,
  whatsapp,
}: {
  products: ActiveProduct[];
  lowStockThreshold: number;
  whatsapp: string;
}) {
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");

  const categories = useMemo(() => {
    const unique = new Set(products.map((product) => product.category).filter(Boolean));
    return ["All", ...unique];
  }, [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((product) => {
      const inCategory = category === "All" || product.category === category;
      const matchesQuery =
        q === "" ||
        `${product.name} ${product.description} ${product.sku}`.toLowerCase().includes(q);
      return inCategory && matchesQuery;
    });
  }, [products, category, query]);

  return (
    <div id="shop-grid" className="mx-auto max-w-6xl px-4 py-12">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              aria-pressed={category === cat}
              onClick={() => setCategory(cat)}
              className={`rounded-full border px-3 py-1 text-sm ${
                category === cat ? "border-jnl-accent bg-jnl-accent text-white" : "border-jnl-line"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 rounded-md border border-jnl-line px-3 py-1.5">
          <Search className="h-4 w-4 text-jnl-muted" />
          <input
            type="search"
            placeholder="Search products"
            aria-label="Search products"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-40 text-sm outline-none"
          />
        </label>
      </div>
      <p className="mb-4 text-sm text-jnl-muted">
        {filtered.length} product{filtered.length === 1 ? "" : "s"}
        {query && ` for "${query}"`}
      </p>
      {filtered.length === 0 ? (
        <p className="py-12 text-center text-jnl-muted">No products match your search.</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              lowStockThreshold={lowStockThreshold}
              whatsapp={whatsapp}
            />
          ))}
        </div>
      )}
    </div>
  );
}