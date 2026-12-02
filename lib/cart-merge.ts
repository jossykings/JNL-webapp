import { useCartStore } from "@/stores/cart";

export async function mergeGuestCartAfterAuth(): Promise<void> {
  const items = useCartStore.getState().items;
  if (items.length === 0) return;
  try {
    const res = await fetch("/api/cart/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    if (res.ok) {
      const data = await res.json();
      useCartStore.getState().setItems(data.items);
    }
  } catch {
    // Keep the local guest cart intact if the merge call fails -- matches
    // legacy's behavior of never losing the guest cart on a failed merge.
  }
}