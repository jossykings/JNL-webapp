import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/dal/auth";
import { getOrderDetailForUser } from "@/lib/dal/orders";
import { OrderStatusBadges } from "@/components/account/order-status-badges";
import { CancelOrderButton } from "@/components/account/cancel-order-button";
import { OrderPaymentRetry } from "@/components/account/order-payment-retry";

export default async function AccountOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=/account/orders/${id}`);

  const order = await getOrderDetailForUser(user.id, id);
  if (!order) notFound();

  const canCancel = ["requires_payment", "failed", "processing"].includes(order.paymentStatus);
  const canPay =
    ["requires_payment", "failed"].includes(order.paymentStatus) && order.method !== "bank";

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-jnl-muted">Order {order.number}</p>
          <h2 className="text-xl font-semibold">${(order.totalCents / 100).toFixed(2)}</h2>
          <p className="text-sm text-jnl-muted">
            Placed {order.createdAt.toLocaleDateString("en-CA")} · {order.lines.length} item
            {order.lines.length === 1 ? "" : "s"}
          </p>
        </div>
        <OrderStatusBadges paymentStatus={order.paymentStatus} fulfillmentStatus={order.fulfillmentStatus} />
      </div>

      {order.paymentStatus === "failed" && order.lastPaymentError && (
        <p role="alert" className="rounded-md border border-jnl-line p-4 text-sm text-destructive">
          {order.lastPaymentError}
        </p>
      )}

      {order.method === "bank" && order.paymentStatus === "requires_payment" && (
        <p className="rounded-md border border-jnl-line bg-jnl-navy/5 p-4 text-sm">
          We&apos;ll follow up by email with an invoice for this order — no online payment is needed
          right now.
        </p>
      )}

      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <h3 className="font-semibold">Items</h3>
          <div className="mt-2 rounded-lg border border-jnl-line p-4">
            {order.lines.map((line) => (
              <div key={line.id} className="flex justify-between py-1 text-sm">
                <span>
                  {line.name} × {line.qty}
                </span>
                <span>${(line.lineCents / 100).toFixed(2)}</span>
              </div>
            ))}
            <div className="mt-3 flex justify-between border-t border-jnl-line pt-3 text-sm">
              <span>Subtotal</span>
              <span>${(order.subtotalCents / 100).toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span>Shipping{order.shippingLabel ? ` · ${order.shippingLabel}` : ""}</span>
              <span>{order.shippingCents ? `$${(order.shippingCents / 100).toFixed(2)}` : "Free"}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span>{order.taxLabel || "Tax"}</span>
              <span>${(order.taxCents / 100).toFixed(2)}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-jnl-line pt-2 font-semibold">
              <span>Total</span>
              <span>${(order.totalCents / 100).toFixed(2)}</span>
            </div>
          </div>
        </div>

        <div>
          <h3 className="font-semibold">Delivery</h3>
          <div className="mt-2 rounded-lg border border-jnl-line p-4 text-sm">
            <p>{order.shippingAddress.name}</p>
            <p>{order.shippingAddress.street}</p>
            <p>
              {order.shippingAddress.city}, {order.shippingAddress.province}{" "}
              {order.shippingAddress.postalCode}
            </p>
            {order.estimateDeliveryAt && (
              <p className="mt-2 text-jnl-muted">Estimated delivery {order.estimateDeliveryAt}</p>
            )}
            {order.shipment ? (
              <div className="mt-3 rounded-md border border-jnl-line p-3">
                <p className="font-medium">{order.shipment.carrier || "Carrier"}</p>
                <p className="font-mono text-xs">{order.shipment.trackingNumber}</p>
                {order.shipment.trackingUrl && (
                  <a
                    href={order.shipment.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-jnl-accent"
                  >
                    Track with the carrier
                  </a>
                )}
              </div>
            ) : (
              <p className="mt-3 text-jnl-muted">Tracking appears here once your order ships.</p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            {order.invoiceId && (
              <a
                href={`/api/invoices/${order.invoiceId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium text-jnl-accent"
              >
                Download invoice
              </a>
            )}
            {canCancel && <CancelOrderButton orderId={order.id} />}
          </div>

          {canPay && (
            <div className="mt-4">
              <OrderPaymentRetry orderId={order.id} />
            </div>
          )}
        </div>
      </div>

      <div>
        <h3 className="font-semibold">Timeline</h3>
        <ol className="mt-2 space-y-3 border-l border-jnl-line pl-4">
          {order.events.map((event) => (
            <li key={event.id} className="text-sm">
              <p className="font-medium">{event.label}</p>
              <p className="text-jnl-muted">
                {event.at.toLocaleString("en-CA")}
                {event.actor ? ` · ${event.actor}` : ""}
              </p>
              {event.note && <p className="text-jnl-muted">{event.note}</p>}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
