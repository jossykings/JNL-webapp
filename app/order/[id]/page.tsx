import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { PAYMENT_LABEL, FULFILLMENT_LABEL } from "@/lib/orders/status";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=/order/${id}`);

  const order = await prisma.order.findUnique({ where: { id }, include: { lines: true } });
  if (!order || order.userId !== user.id) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-lg font-semibold">Order not found</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <p className="text-sm text-jnl-muted">Order</p>
      <h1 className="text-2xl font-semibold">{order.number}</h1>
      <p className="mt-2 text-sm">
        Payment: <strong>{PAYMENT_LABEL[order.paymentStatus]}</strong> · Fulfillment:{" "}
        <strong>{FULFILLMENT_LABEL[order.fulfillmentStatus]}</strong>
      </p>

      {order.method === "bank" && order.paymentStatus === "requires_payment" && (
        <p className="mt-4 rounded-md border border-jnl-line bg-jnl-navy/5 p-4 text-sm">
          We&apos;ll follow up by email with an invoice for this order — no online payment is needed
          right now.
        </p>
      )}

      {order.paymentStatus === "failed" && (
        <div className="mt-4 rounded-md border border-jnl-line p-4 text-sm">
          <p className="text-destructive">
            {order.lastPaymentError || "The last payment attempt for this order failed."}
          </p>
          <Link href="/checkout" className="mt-2 inline-block font-medium text-jnl-accent">
            Try again
          </Link>
        </div>
      )}

      <div className="mt-6 rounded-lg border border-jnl-line p-6">
        {order.lines.map((line) => (
          <div key={line.id} className="flex justify-between py-2 text-sm">
            <span>
              {line.name} × {line.qty}
            </span>
            <span>${(line.lineCents / 100).toFixed(2)}</span>
          </div>
        ))}
        <div className="mt-4 flex justify-between border-t border-jnl-line pt-4 font-semibold">
          <span>Total</span>
          <span>${(order.totalCents / 100).toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}