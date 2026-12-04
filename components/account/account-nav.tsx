"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SECTIONS = [
  { href: "/account", label: "Orders" },
  { href: "/account/invoices", label: "Invoices" },
  { href: "/account/notifications", label: "Notifications" },
  { href: "/account/profile", label: "Profile" },
];

export function AccountNav() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-2 border-b border-jnl-line pb-4">
      {SECTIONS.map((section) => {
        const isActive =
          section.href === "/account" ? pathname === "/account" : pathname.startsWith(section.href);
        return (
          <Link
            key={section.href}
            href={section.href}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              isActive ? "bg-jnl-accent text-white" : "text-jnl-muted hover:text-jnl-navy"
            }`}
          >
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}