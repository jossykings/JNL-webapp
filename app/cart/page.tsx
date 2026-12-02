import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/dal/auth";
import { getActiveProducts } from "@/lib/dal/products";
import { CartView } from "@/components/shop/cart-view";

export const metadata: Metadata = {
  title: "Cart | Joneli Industries Inc.",
};

export default async function CartPage() {
  const [user, products] = await Promise.all([getCurrentUser(), getActiveProducts()]);

  return <CartView products={products} isAuthenticated={!!user} />;
}