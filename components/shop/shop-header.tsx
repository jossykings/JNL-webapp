import Link from "next/link";
import { getSettingsForHeader } from "@/lib/dal/settings";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { HeaderAuthLinks } from "@/components/layout/header-auth-links";
import { CartLink } from "./cart-link";

export async function ShopHeader() {
  const settings = await getSettingsForHeader();

  return (
    <header className="sticky top-0 z-20 border-b border-jnl-line bg-jnl-navy text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="font-semibold">
          {settings.name}
        </Link>
        <span className="text-sm font-semibold uppercase tracking-wide">JNL SHOP</span>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <HeaderAuthLinks />
          <CartLink />
        </div>
      </div>
    </header>
  );
}