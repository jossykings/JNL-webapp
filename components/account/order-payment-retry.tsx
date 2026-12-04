"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { SandboxPaymentPanel } from "@/components/checkout/sandbox-payment-panel";
import { StripePaymentPanel } from "@/components/checkout/stripe-payment-panel";
import { showError } from "@/lib/toast";

type RetryState = {
  mode: "sandbox" | "stripe";
  paymentIntentId: string;
  clientSecret: string;
  publishableKey: string;
};

export function OrderPaymentRetry({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [retry, setRetry] = useState<RetryState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startRetry = useCallback(async () => {
    setError(null);
    setRetry(null);
    const res = await fetch(`/api/checkout/${orderId}/retry`, { method: "POST" });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const message = data?.error ?? "Payment is unavailable right now";
      showError(message);
      setError(message);
      return;
    }
    setRetry({
      mode: data.mode,
      paymentIntentId: data.paymentIntentId,
      clientSecret: data.clientSecret,
      publishableKey: data.publishableKey ?? "",
    });
  }, [orderId]);

  useEffect(() => {
    // Fetches a fresh PaymentIntent from the server as soon as this panel
    // mounts -- there's nothing to derive locally, this is synchronizing
    // with an external system (the payment provider).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    startRetry();
  }, [startRetry]);

  async function handleConfirmed(status: string) {
    if (status === "succeeded") {
      await fetch(`/api/checkout/${orderId}/sync`, { method: "POST" });
      router.refresh();
      return;
    }
    if (status === "canceled") {
      setError("This payment was cancelled.");
      setRetry(null);
      return;
    }
    // requires_action / requires_payment_method -- stay on this panel; it
    // already surfaces its own inline error for a decline.
  }

  if (error) {
    return (
      <div>
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
        <button type="button" onClick={startRetry} className="mt-2 text-sm font-medium text-jnl-accent">
          Try again
        </button>
      </div>
    );
  }
  if (!retry) {
    return <p className="text-sm text-jnl-muted">Preparing payment...</p>;
  }

  return retry.mode === "sandbox" ? (
    <SandboxPaymentPanel paymentIntentId={retry.paymentIntentId} onConfirmed={handleConfirmed} />
  ) : (
    <StripePaymentPanel
      publishableKey={retry.publishableKey}
      clientSecret={retry.clientSecret}
      onConfirmed={handleConfirmed}
    />
  );
}