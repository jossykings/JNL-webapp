"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useCartStore } from "@/stores/cart";

export function AddToCartButton({ productId, stock }: { productId: string; stock: number }) {
  const add = useCartStore((state) => state.add);
  const items = useCartStore((state) => state.items);
  const [message, setMessage] = useState<string | null>(null);

  const currentQty = items.find((item) => item.id === productId)?.qty ?? 0;

  function handleClick() {
    if (stock <= 0) {
      setMessage("That product is out of stock");
      return;
    }
    if (currentQty >= stock) {
      setMessage(`Only ${stock} in stock`);
      return;
    }
    add(productId, stock);
    setMessage("Added to cart");
  }

  return (
    <div className="mt-3">
      <Button type="button" onClick={handleClick} disabled={stock <= 0} className="w-full">
        {stock <= 0 ? "Notify me" : "Add to cart"}
      </Button>
      {message && <p className="mt-1 text-xs text-jnl-muted">{message}</p>}
    </div>
  );
}