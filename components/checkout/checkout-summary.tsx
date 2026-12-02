export function CheckoutSummary({
  subtotalCents,
  shippingCents,
  shippingLabel,
  taxCents,
  taxLabel,
  totalCents,
  addressReady,
  error,
}: {
  subtotalCents: number;
  shippingCents: number;
  shippingLabel: string;
  taxCents: number;
  taxLabel: string;
  totalCents: number;
  addressReady: boolean;
  error: string;
}) {
  const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

  return (
    <div className="rounded-lg border border-jnl-line p-6">
      <h2 className="font-semibold">Order summary</h2>
      <div className="mt-4 flex justify-between text-sm">
        <span>Subtotal</span>
        <span>{money(subtotalCents)}</span>
      </div>
      <div className="mt-2 flex justify-between text-sm">
        <span>Shipping{shippingLabel ? ` (${shippingLabel})` : ""}</span>
        <span>{addressReady ? money(shippingCents) : "—"}</span>
      </div>
      <div className="mt-2 flex justify-between text-sm">
        <span>{taxLabel || "Tax"}</span>
        <span>{addressReady ? money(taxCents) : "—"}</span>
      </div>
      <div className="mt-4 flex justify-between border-t border-jnl-line pt-4 font-semibold">
        <span>Total</span>
        <span>{addressReady ? money(totalCents) : money(subtotalCents)}</span>
      </div>
      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}