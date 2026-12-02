import { getCurrentUser } from "@/lib/dal/auth";
import { getCartForUser } from "@/lib/dal/cart";
import { ShopHeader } from "@/components/shop/shop-header";
import { CartHydrator } from "@/components/shop/cart-hydrator";
import { CartServerSync } from "@/components/shop/cart-server-sync";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const initialItems = user ? await getCartForUser(user.id) : [];

  return (
    <>
      {user && <CartHydrator initialItems={initialItems} />}
      <CartServerSync isAuthenticated={!!user} />
      <ShopHeader />
      <main>{children}</main>
    </>
  );
}