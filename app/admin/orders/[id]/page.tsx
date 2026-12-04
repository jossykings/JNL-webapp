import { redirect, notFound } from "next/navigation";
import { getCurrentStaff } from "@/lib/dal/auth";
import { getAdminOrderDetail } from "@/lib/dal/admin-orders";
import { FulfillmentForm } from "@/components/admin/fulfillment-form";
import { TrackingForm } from "@/components/admin/tracking-form";

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");

  const { id } = await params;
  const order = await getAdminOrderDetail(id);
  if (!order) notFound();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-jnl-muted">Order</p>
        <h2 className="text-xl font-semibold">{order.number}</h2>
        <p className="text-sm text-jnl-muted">
          {order.customerName} · {order.customerEmail} · {order.customerPhone}
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-lg border border-jnl-line p-4">
          <h3 className="font-semibold">Items</h3>
          {order.lines.map((line) => (
            <div key={line.id} className="flex justify-between py-1 text-sm">
              <span>
                {line.name} × {line.qty} ({line.sku})
              </span>
              <span>${(line.lineCents / 100).toFixed(2)}</span>
            </div>
          ))}
          <div className="mt-3 flex justify-between border-t border-jnl-line pt-3 font-semibold text-sm">
            <span>Total</span>
            <span>${(order.totalCents / 100).toFixed(2)}</span>
          </div>
          {order.invoice && (
            <a
              href={`/api/admin/invoices/${order.invoice.id}/pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-block text-sm font-medium text-jnl-accent"
            >
              Download invoice {order.invoice.number}
            </a>
          )}
        </div>

        <div className="space-y-4">
          <FulfillmentForm orderId={order.id} currentStatus={order.fulfillmentStatus} />
          {order.shipment && <TrackingForm orderId={order.id} />}
        </div>
      </div>

      <div className="rounded-lg border border-jnl-line p-4">
        <h3 className="font-semibold">Event timeline</h3>
        <ol className="mt-2 space-y-2">
          {order.events.map((event) => (
            <li key={event.id} className="text-sm">
              <span className="font-medium">{event.label}</span>{" "}
              <span className="text-jnl-muted">
                — {event.at.toLocaleString("en-CA")} · {event.actor}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className="rounded-lg border border-jnl-line p-4">
        <h3 className="font-semibold">Recent audit entries</h3>
        <ol className="mt-2 space-y-1">
          {order.auditEntries.map((entry) => (
            <li key={entry.id} className="text-sm text-jnl-muted">
              {entry.at.toLocaleString("en-CA")} · {entry.actor} · {entry.action}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}