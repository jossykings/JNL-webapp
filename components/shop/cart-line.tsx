"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { ProductIcon } from "./product-icon";
import { useCartStore } from "@/stores/cart";
import type { ActiveProduct } from "@/lib/dal/products";

export function CartLine({ product, qty }: { product: ActiveProduct; qty: number }) {
  const setQty = useCartStore((state) => state.setQty);
  const remove = useCartStore((state) => state.remove);
  const lineDollars = (product.priceCents * qty) / 100;

  return (
    <div className="flex items-center gap-4 border-b border-jnl-line py-4 last:border-b-0">
      <div className="relative h-16 w-16 flex-shrink-0 overflow-hidden rounded-md bg-jnl-bg">
        {product.image ? (
          <Image src={product.image} alt={product.name} fill className="object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center">
            <ProductIcon icon={product.icon} className="h-6 w-6 text-jnl-muted" />
          </div>
        )}
      </div>
      <div className="flex-1">
        <p className="font-medium">{product.name}</p>
        <p className="text-sm text-jnl-muted">
          {(product.priceCents / 100).toFixed(2)} each
          {product.sku ? ` · SKU ${product.sku}` : ""}
        </p>
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setQty(product.id, qty - 1, product.stock)}
            className="h-7 w-7 rounded border border-jnl-line"
            aria-label="Decrease quantity"
          >
            −
          </button>
          <span className="w-6 text-center">{qty}</span>
          <button
            type="button"
            onClick={() => setQty(product.id, qty + 1, product.stock)}
            className="h-7 w-7 rounded border border-jnl-line"
            aria-label="Increase quantity"
          >
            +
          </button>
        </div>
      </div>
      <p className="font-medium">${lineDollars.toFixed(2)}</p>
      <button
        type="button"
        onClick={() => remove(product.id)}
        aria-label={`Remove ${product.name}`}
        className="text-jnl-muted"
      >
        <X className="h-5 w-5" />
      </button>
    </div>
  );
}