import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/dal/auth";
import { prisma } from "@/lib/prisma";
import { isSandboxMode } from "@/lib/payments/provider-mode";

export default async function AdminPaymentsPage() {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");

  const orders = await prisma.order.findMany({
    where: {
      OR: [
        { paymentIntentId: { not: "" } },
        { paymentStatus: { in: ["failed", "requires_payment", "processing"] } },
      ],
    },
    orderBy: { createdAt: "desc" },
  });

  const sandbox = isSandboxMode();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Payments</h2>
        <span className="rounded-full bg-jnl-navy/10 px-3 py-1 text-xs">
          {sandbox ? "Sandbox mode" : "Stripe live"}
        </span>
      </div>
      <div className="overflow-x-auto rounded-lg border border-jnl-line">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-jnl-line text-left text-jnl-muted">
              <th className="p-3">Order</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Status</th>
              <th className="p-3">Amount</th>
              <th className="p-3">Refunds</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b border-jnl-line last:border-0">
                <td className="p-3">
                  <p className="font-medium">{o.number}</p>
                  <p className="font-mono text-xs text-jnl-muted">{o.paymentIntentId || "—"}</p>
                </td>
                <td className="p-3">{o.customerName}</td>
                <td className="p-3">
                  <span className="capitalize">{o.paymentStatus.replace(/_/g, " ")}</span>
                  {o.lastPaymentError && <p className="text-xs text-destructive">{o.lastPaymentError}</p>}
                </td>
                <td className="p-3">${(o.totalCents / 100).toFixed(2)}</td>
                <td className="p-3">
                  {o.refundedCents > 0 ? `$${(o.refundedCents / 100).toFixed(2)}` : "No refunds"}
                </td>
                <td className="p-3">
                  {["paid", "partially_refunded", "refunded"].includes(o.paymentStatus) && (
                    <a
                      href={`/api/admin/payments/${o.id}/receipt`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-jnl-accent"
                    >
                      Receipt
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}