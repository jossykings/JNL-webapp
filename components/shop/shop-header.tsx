import Link from "next/link";
import { getSettingsForHeader } from "@/lib/dal/settings";
import { getCurrentUser } from "@/lib/dal/auth";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { CartLink } from "./cart-link";
import { SignOutButton } from "./sign-out-button";

export async function ShopHeader() {
  const [settings, user] = await Promise.all([getSettingsForHeader(), getCurrentUser()]);

  return (
    <header className="sticky top-0 z-20 border-b border-jnl-line bg-jnl-navy text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="font-semibold">
          {settings.name}
        </Link>
        <span className="text-sm font-semibold uppercase tracking-wide">JNL SHOP</span>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          {user && (
            <>
              <Link href="/account" className="text-sm">
                Account
              </Link>
              <SignOutButton />
            </>
          )}
          <CartLink />
        </div>
      </div>
    </header>
  );
}