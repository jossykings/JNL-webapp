import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal/auth";
import { getInvoicesForUser } from "@/lib/dal/invoices";

export default async function AccountInvoicesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/account/invoices");

  const invoices = await getInvoicesForUser(user.id);

  if (invoices.length === 0) {
    return (
      <div className="rounded-lg border border-jnl-line p-12 text-center">
        <p className="text-lg font-semibold">No invoices yet</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-jnl-line">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-jnl-line text-left text-jnl-muted">
            <th className="p-3">Invoice</th>
            <th className="p-3">Date</th>
            <th className="p-3">Total</th>
            <th className="p-3">Payment</th>
            <th className="p-3"></th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => (
            <tr key={invoice.id} className="border-b border-jnl-line last:border-0">
              <td className="p-3">
                <p className="font-medium">{invoice.number}</p>
                {invoice.orderNumber && <p className="text-jnl-muted">Order {invoice.orderNumber}</p>}
              </td>
              <td className="p-3">{invoice.date.toLocaleDateString("en-CA")}</td>
              <td className="p-3">${(invoice.totalCents / 100).toFixed(2)}</td>
              <td className="p-3 capitalize">{invoice.paymentStatus}</td>
              <td className="p-3">
                <a
                  href={`/api/invoices/${invoice.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-jnl-accent"
                >
                  PDF
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}