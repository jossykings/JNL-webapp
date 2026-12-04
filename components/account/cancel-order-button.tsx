"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

export function CancelOrderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [isCancelling, setIsCancelling] = useState(false);

  async function handleCancel() {
    setIsCancelling(true);
    const res = await fetch(`/api/checkout/${orderId}/cancel`, { method: "POST" });
    const data = await res.json().catch(() => null);
    setIsCancelling(false);
    if (!res.ok) {
      showError(data?.error ?? "Could not cancel this order");
      return;
    }
    showSuccess("Order cancelled");
    router.refresh();
  }

  return (
    <Button type="button" variant="outline" disabled={isCancelling} onClick={handleCancel}>
      {isCancelling ? "Cancelling..." : "Cancel order"}
    </Button>
  );
}