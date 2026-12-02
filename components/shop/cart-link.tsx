"use client";

import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { useCartStore, selectCartQty } from "@/stores/cart";

export function CartLink() {
  const qty = useCartStore(selectCartQty);

  return (
    <Link href="/cart" aria-label={`Cart: ${qty} item(s)`} className="flex items-center gap-1">
      <ShoppingCart className="h-5 w-5" />
      <span className="text-sm font-medium">{qty}</span>
    </Link>
  );
}