import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/dal/auth";
import { getSalesData } from "@/lib/dal/admin-sales";
import { SalesRangePicker } from "@/components/admin/sales-range-picker";

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export default async function AdminSalesPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");

  const params = await searchParams;
  const data = await getSalesData(params);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <SalesRangePicker activeRange={data.range.key} />
        <a
          href={`/api/admin/sales/csv?${params.range ? `range=${params.range}` : ""}`}
          className="text-sm font-medium text-jnl-accent"
        >
          Export CSV
        </a>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ["Orders", data.kpis.orders],
          ["Gross revenue", money(data.kpis.revenueCents)],
          ["Collected", money(data.kpis.paidCents)],
          ["Outstanding", money(data.kpis.outstandingCents)],
          ["Units sold", data.kpis.units],
          ["Average order", money(data.kpis.avgOrderCents)],
          ["Distinct customers", data.kpis.distinctCustomers],
          ["Units in stock", data.kpis.stockUnits],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-lg border border-jnl-line p-4">
            <p className="text-xs text-jnl-muted">{label}</p>
            <p className="mt-1 text-lg font-semibold">{value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-jnl-line p-4">
        <h3 className="font-semibold">Revenue over time</h3>
        <div className="mt-4 flex h-40 items-end gap-1 overflow-x-auto">
          {(() => {
            const max = Math.max(1, ...data.series.map((p) => p.revenueCents));
            return data.series.map((point) => (
              <div key={point.label} className="flex min-w-[8px] flex-1 flex-col items-center gap-1">
                <div
                  title={`${point.label}: ${money(point.revenueCents)} (${point.orders} orders)`}
                  className="w-full rounded-t bg-jnl-accent"
                  style={{ height: `${Math.max(2, (point.revenueCents / max) * 100)}%` }}
                />
              </div>
            ));
          })()}
        </div>
        <div className="mt-2 flex justify-between text-xs text-jnl-muted">
          <span>{data.series[0]?.label}</span>
          <span>{data.series[data.series.length - 1]?.label}</span>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-lg border border-jnl-line p-4">
          <h3 className="font-semibold">By payment status</h3>
          {Object.entries(data.byPaymentStatus).map(([status, count]) => (
            <div key={status} className="flex justify-between py-1 text-sm">
              <span className="capitalize">{status.replace(/_/g, " ")}</span>
              <span>{count}</span>
            </div>
          ))}
        </div>
        <div className="rounded-lg border border-jnl-line p-4">
          <h3 className="font-semibold">By method</h3>
          {Object.entries(data.byMethod).map(([method, count]) => (
            <div key={method} className="flex justify-between py-1 text-sm">
              <span className="capitalize">{method}</span>
              <span>{count}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-jnl-line p-4">
        <h3 className="font-semibold">Products</h3>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-jnl-muted">
                <th className="p-2">Product</th>
                <th className="p-2">Sold</th>
                <th className="p-2">Revenue</th>
                <th className="p-2">Stock</th>
                <th className="p-2">Stock value</th>
              </tr>
            </thead>
            <tbody>
              {data.products.map((p) => (
                <tr key={p.id} className="border-t border-jnl-line">
                  <td className="p-2">{p.name}</td>
                  <td className="p-2">{p.qty}</td>
                  <td className="p-2">{money(p.revenueCents)}</td>
                  <td className="p-2">{p.stock}</td>
                  <td className="p-2">{money(p.stockValueCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-lg border border-jnl-line p-4">
        <h3 className="font-semibold">Latest orders</h3>
        {data.recent.map((o) => (
          <div key={o.id} className="flex justify-between border-t border-jnl-line py-2 text-sm first:border-0">
            <span>{o.number}</span>
            <span>{o.customerName}</span>
            <span>{money(o.totalCents)}</span>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-jnl-line p-4">
        <h3 className="font-semibold">Page views</h3>
        <div className="mt-2 max-h-64 overflow-y-auto">
          {data.pageViews.map((v) => (
            <div key={v.path} className="flex justify-between py-1 text-sm">
              <span className="font-mono">{v.path}</span>
              <span>{v.hits}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}