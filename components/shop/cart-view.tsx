"use client";

import Link from "next/link";
import { useCartStore } from "@/stores/cart";
import { CartLine } from "./cart-line";
import { CartSummary } from "./cart-summary";
import type { ActiveProduct } from "@/lib/dal/products";

export function CartView({
  products,
  isAuthenticated,
}: {
  products: ActiveProduct[];
  isAuthenticated: boolean;
}) {
  const items = useCartStore((state) => state.items);

  const lines = items
    .map((item) => {
      const product = products.find((p) => p.id === item.id);
      return product ? { product, qty: item.qty } : null;
    })
    .filter((line): line is { product: ActiveProduct; qty: number } => line !== null);

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-lg font-semibold">Your cart is empty</p>
        <Link
          href="/shop"
          className="mt-4 inline-block rounded-md bg-jnl-accent px-5 py-2.5 text-white"
        >
          Browse the JNL Shop
        </Link>
      </div>
    );
  }

  const subtotalCents = lines.reduce((sum, line) => sum + line.product.priceCents * line.qty, 0);

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="mb-6 text-2xl font-semibold">Your cart</h1>
      <div className="grid gap-8 lg:grid-cols-[1.6fr_0.9fr]">
        <div className="rounded-lg border border-jnl-line p-6">
          {lines.map((line) => (
            <CartLine key={line.product.id} product={line.product} qty={line.qty} />
          ))}
        </div>
        <CartSummary subtotalCents={subtotalCents} isAuthenticated={isAuthenticated} />
      </div>
    </div>
  );
}