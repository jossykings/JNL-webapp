"use client";

import { useState } from "react";
import { loadStripe, type Stripe as StripeJs } from "@stripe/stripe-js";
import { Elements, CardElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { Button } from "@/components/ui/button";

let stripePromise: Promise<StripeJs | null> | null = null;
function getStripeJs(publishableKey: string): Promise<StripeJs | null> {
  if (!stripePromise) {
    stripePromise = loadStripe(publishableKey);
  }
  return stripePromise;
}

function CardForm({
  clientSecret,
  onConfirmed,
}: {
  clientSecret: string;
  onConfirmed: (status: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePay() {
    if (!stripe || !elements) return;
    const cardElement = elements.getElement(CardElement);
    if (!cardElement) return;

    setIsConfirming(true);
    setError(null);

    const result = await stripe.confirmCardPayment(clientSecret, {
      payment_method: { card: cardElement },
    });

    setIsConfirming(false);

    if (result.error) {
      setError(result.error.message ?? "Your card could not be processed.");
      onConfirmed("requires_payment_method");
      return;
    }

    onConfirmed(result.paymentIntent?.status ?? "requires_action");
  }

  return (
    <div className="rounded-lg border border-jnl-line p-6">
      <p className="font-semibold">Card details</p>
      <div className="mt-4 rounded-md border border-jnl-line p-3">
        <CardElement options={{ hidePostalCode: false }} />
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="button" className="mt-4 w-full" disabled={isConfirming || !stripe} onClick={handlePay}>
        {isConfirming ? "Processing..." : "Pay"}
      </Button>
    </div>
  );
}

export function StripePaymentPanel({
  publishableKey,
  clientSecret,
  onConfirmed,
}: {
  publishableKey: string;
  clientSecret: string;
  onConfirmed: (status: string) => void;
}) {
  if (!publishableKey) {
    return (
      <p role="alert" className="rounded-lg border border-jnl-line p-6 text-sm text-destructive">
        Payments are temporarily unavailable. Please try again shortly.
      </p>
    );
  }

  return (
    <Elements stripe={getStripeJs(publishableKey)}>
      <CardForm clientSecret={clientSecret} onConfirmed={onConfirmed} />
    </Elements>
  );
}