import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal/auth";
import { getOrdersForUser } from "@/lib/dal/orders";
import { OrderStatusBadges } from "@/components/account/order-status-badges";

export default async function AccountOrdersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/account");

  const orders = await getOrdersForUser(user.id);

  if (orders.length === 0) {
    return (
      <div className="rounded-lg border border-jnl-line p-12 text-center">
        <p className="text-lg font-semibold">No orders yet</p>
        <Link href="/shop" className="mt-2 inline-block font-medium text-jnl-accent">
          Start shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((order) => (
        <Link
          key={order.id}
          href={`/account/orders/${order.id}`}
          className="flex items-center justify-between gap-4 rounded-lg border border-jnl-line p-4 hover:border-jnl-accent"
        >
          <div>
            <p className="font-semibold">{order.number}</p>
            <p className="text-sm text-jnl-muted">
              {order.createdAt.toLocaleDateString("en-CA")} · {order.itemCount} item
              {order.itemCount === 1 ? "" : "s"}
            </p>
          </div>
          <OrderStatusBadges paymentStatus={order.paymentStatus} fulfillmentStatus={order.fulfillmentStatus} />
          <p className="font-semibold">${(order.totalCents / 100).toFixed(2)}</p>
        </Link>
      ))}
    </div>
  );
}