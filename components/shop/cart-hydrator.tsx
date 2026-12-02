"use client";

import { useEffect, useRef } from "react";
import { useCartStore, type CartLine } from "@/stores/cart";

export function CartHydrator({ initialItems }: { initialItems: CartLine[] }) {
  const setItems = useCartStore((state) => state.setItems);
  const didHydrate = useRef(false);

  useEffect(() => {
    if (didHydrate.current) return;
    didHydrate.current = true;
    setItems(initialItems);
  }, [initialItems, setItems]);

  return null;
}