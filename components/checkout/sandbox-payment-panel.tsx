"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function SandboxPaymentPanel({
  paymentIntentId,
  onConfirmed,
}: {
  paymentIntentId: string;
  onConfirmed: (status: string) => void;
}) {
  const [outcome, setOutcome] = useState<"succeed" | "fail" | "auth" | "cancel">("succeed");
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setIsConfirming(true);
    setError(null);
    const res = await fetch("/api/payments/sandbox/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentIntentId, outcome }),
    });
    const data = await res.json();
    setIsConfirming(false);
    if (!res.ok) {
      setError(data.error ?? "Something went wrong");
      return;
    }
    onConfirmed(data.status);
  }

  return (
    <div className="rounded-lg border border-jnl-line p-6">
      <p className="font-semibold">🧪 Test payment environment</p>
      <p className="mt-1 text-sm text-jnl-muted">
        This store is in test mode. No real card details are accepted and no money moves.
      </p>
      <label className="mt-4 block text-sm">
        Test result
        <select
          value={outcome}
          onChange={(event) => setOutcome(event.target.value as typeof outcome)}
          className="mt-1 w-full rounded-md border border-jnl-line px-3 py-2"
        >
          <option value="succeed">Successful payment</option>
          <option value="fail">Declined card</option>
          <option value="auth">Requires authentication (3-D Secure)</option>
        </select>
      </label>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="button" className="mt-4 w-full" disabled={isConfirming} onClick={handleConfirm}>
        {isConfirming ? "Processing..." : "Pay (sandbox)"}
      </Button>
    </div>
  );
}