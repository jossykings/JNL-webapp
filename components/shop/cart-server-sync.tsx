"use client";

import { useEffect, useRef } from "react";
import { useCartStore } from "@/stores/cart";

export function CartServerSync({ isAuthenticated }: { isAuthenticated: boolean }) {
  const items = useCartStore((state) => state.items);
  const skipNextSync = useRef(true);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (skipNextSync.current) {
      skipNextSync.current = false;
      return;
    }
    fetch("/api/cart", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    }).catch(() => {});
  }, [items, isAuthenticated]);

  return null;
}