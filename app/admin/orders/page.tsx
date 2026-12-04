import Link from "next/link";
import { redirect } from "next/navigation";
import type { PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { getCurrentStaff } from "@/lib/dal/auth";
import { listAdminOrders } from "@/lib/dal/admin-orders";
import { OrdersFilterBar } from "@/components/admin/orders-filter-bar";

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    paymentStatus?: string;
    fulfillmentStatus?: string;
  }>;
}) {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");

  const params = await searchParams;
  const { total, orders } = await listAdminOrders({
    q: params.q,
    paymentStatus: params.paymentStatus as PaymentStatus | undefined,
    fulfillmentStatus: params.fulfillmentStatus as FulfillmentStatus | undefined,
  });

  const csvParams = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v) as [string, string][]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <OrdersFilterBar />
        <a href={`/api/admin/orders/csv?${csvParams.toString()}`} className="text-sm font-medium text-jnl-accent">
          Export CSV
        </a>
      </div>
      <p className="text-sm text-jnl-muted">{total} orders</p>
      <div className="overflow-x-auto rounded-lg border border-jnl-line">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-jnl-line text-left text-jnl-muted">
              <th className="p-3">Order</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Payment</th>
              <th className="p-3">Fulfillment</th>
              <th className="p-3">Total</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b border-jnl-line last:border-0 hover:bg-jnl-navy/5">
                <td className="p-3">
                  <Link href={`/admin/orders/${o.id}`} className="font-medium text-jnl-accent">
                    {o.number}
                  </Link>
                  <p className="text-jnl-muted">{o.createdAt.toLocaleDateString("en-CA")}</p>
                </td>
                <td className="p-3">
                  <p>{o.customerName}</p>
                  <p className="text-jnl-muted">{o.customerEmail}</p>
                </td>
                <td className="p-3 capitalize">{o.paymentStatus.replace(/_/g, " ")}</td>
                <td className="p-3 capitalize">{o.fulfillmentStatus.replace(/_/g, " ")}</td>
                <td className="p-3">${(o.totalCents / 100).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}