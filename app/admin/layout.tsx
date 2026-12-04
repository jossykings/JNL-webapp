import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentStaff } from "@/lib/dal/auth";
import { StaffSignOutButton } from "@/components/admin/staff-sign-out-button";

const TABS = [
  { href: "/admin/sales", label: "Sales" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/invoices", label: "Invoices" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/quotes", label: "Quotes" },
  { href: "/admin/settings", label: "Settings" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-sm text-jnl-muted">Admin</p>
          <h1 className="text-xl font-semibold">
            {staff.name} · <span className="capitalize">{staff.role}</span>
          </h1>
        </div>
        <StaffSignOutButton />
      </div>
      <nav className="flex flex-wrap gap-2 border-b border-jnl-line pb-4">
        {TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            className="rounded-md px-3 py-1.5 text-sm font-medium text-jnl-muted hover:bg-jnl-accent hover:text-white"
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <div className="mt-6">{children}</div>
    </div>
  );
}