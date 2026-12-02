import { create } from "zustand";
import { persist } from "zustand/middleware";

export type CartLine = { id: string; qty: number };

type CartState = {
  items: CartLine[];
  setItems: (items: CartLine[]) => void;
  add: (productId: string, maxQty: number) => void;
  setQty: (productId: string, qty: number, maxQty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
};

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      setItems: (items) => set({ items }),
      add: (productId, maxQty) => {
        const items = get().items;
        const existing = items.find((item) => item.id === productId);
        if (existing) {
          set({
            items: items.map((item) =>
              item.id === productId ? { ...item, qty: Math.min(maxQty, item.qty + 1) } : item
            ),
          });
        } else {
          set({ items: [...items, { id: productId, qty: 1 }] });
        }
      },
      setQty: (productId, qty, maxQty) => {
        const clamped = Math.max(1, Math.min(maxQty, qty));
        set({
          items: get().items.map((item) =>
            item.id === productId ? { ...item, qty: clamped } : item
          ),
        });
      },
      remove: (productId) => {
        set({ items: get().items.filter((item) => item.id !== productId) });
      },
      clear: () => set({ items: [] }),
    }),
    { name: "jnl-cart" }
  )
);

export const selectCartQty = (state: CartState): number =>
  state.items.reduce((sum, item) => sum + item.qty, 0);