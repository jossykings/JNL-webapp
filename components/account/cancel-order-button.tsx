"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function CancelOrderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [isCancelling, setIsCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCancel() {
    setIsCancelling(true);
    setError(null);
    const res = await fetch(`/api/checkout/${orderId}/cancel`, { method: "POST" });
    const data = await res.json().catch(() => null);
    setIsCancelling(false);
    if (!res.ok) {
      setError(data?.error ?? "Could not cancel this order");
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <Button type="button" variant="outline" disabled={isCancelling} onClick={handleCancel}>
        {isCancelling ? "Cancelling..." : "Cancel order"}
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}