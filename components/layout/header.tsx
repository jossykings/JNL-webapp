import Link from "next/link";
import { getSettingsForHeader } from "@/lib/dal/settings";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { MobileMenu, type NavLink } from "@/components/layout/mobile-menu";
import { HeaderAuthLinks } from "@/components/layout/header-auth-links";

const NAV_LINKS: NavLink[] = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/engineering", label: "Project Engineering" },
  { href: "/shop", label: "JNL Shop" },
  { href: "/contact", label: "Contact" },
];

export async function Header() {
  const settings = await getSettingsForHeader();

  return (
    <header className="border-b border-jnl-line bg-jnl-navy text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="font-semibold">
          {settings.name}
        </Link>
        <nav className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="text-sm">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <HeaderAuthLinks />
          <ThemeToggle />
          <MobileMenu links={NAV_LINKS} />
        </div>
      </div>
    </header>
  );
}