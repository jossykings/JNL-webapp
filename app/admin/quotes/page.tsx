import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/dal/auth";
import { listAdminQuotes } from "@/lib/dal/admin-quotes";
import { QuoteStatusSelect } from "@/components/admin/quote-status-select";

export default async function AdminQuotesPage() {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");

  const quotes = await listAdminQuotes();

  if (quotes.length === 0) {
    return (
      <div className="rounded-lg border border-jnl-line p-12 text-center">
        <p className="text-lg font-semibold">No quote requests yet</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {quotes.map((quote) => (
        <div key={quote.id} className="rounded-lg border border-jnl-line p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-semibold">{quote.name}</p>
              <p className="text-sm text-jnl-muted">
                {quote.email} {quote.phone ? `· ${quote.phone}` : ""}
              </p>
              <p className="text-sm text-jnl-muted">
                {quote.service || "General inquiry"} {quote.province ? `· ${quote.province}` : ""}{" "}
                {quote.timeline ? `· ${quote.timeline}` : ""}
              </p>
            </div>
            <QuoteStatusSelect quoteId={quote.id} status={quote.status} />
          </div>
          <p className="mt-3 text-sm">{quote.details}</p>
          <a
            href={`mailto:${quote.email}?subject=${encodeURIComponent(
              `Re: your quote request`
            )}`}
            className="mt-2 inline-block text-sm font-medium text-jnl-accent"
          >
            Reply with a quotation
          </a>
        </div>
      ))}
    </div>
  );
}