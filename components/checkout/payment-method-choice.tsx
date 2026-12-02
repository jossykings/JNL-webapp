"use client";

export type PaymentMethodValue = "card" | "bank";

export function PaymentMethodChoice({
  value,
  onChange,
}: {
  value: PaymentMethodValue;
  onChange: (value: PaymentMethodValue) => void;
}) {
  return (
    <fieldset className="rounded-lg border border-jnl-line p-6">
      <legend className="font-semibold">How would you like to pay?</legend>
      <label className="mt-4 flex items-start gap-3 text-sm">
        <input
          type="radio"
          name="paymentMethod"
          checked={value === "card"}
          onChange={() => onChange("card")}
          className="mt-1"
        />
        <span>
          <span className="font-medium">Pay by card now</span>
          <span className="block text-jnl-muted">Secure card payment, confirmed immediately.</span>
        </span>
      </label>
      <label className="mt-3 flex items-start gap-3 text-sm">
        <input
          type="radio"
          name="paymentMethod"
          checked={value === "bank"}
          onChange={() => onChange("bank")}
          className="mt-1"
        />
        <span>
          <span className="font-medium">Pay later — invoice me</span>
          <span className="block text-jnl-muted">
            Place the order now; we&apos;ll follow up by email with an invoice.
          </span>
        </span>
      </label>
    </fieldset>
  );
}