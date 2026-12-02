"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export function CartSummary({
  subtotalCents,
  isAuthenticated,
}: {
  subtotalCents: number;
  isAuthenticated: boolean;
}) {
  return (
    <div className="rounded-lg border border-jnl-line p-6">
      <div className="flex items-center justify-between text-sm">
        <span>Subtotal (before shipping &amp; tax)</span>
        <span className="font-medium">${(subtotalCents / 100).toFixed(2)}</span>
      </div>
      <div className="mt-2 flex items-center justify-between text-sm text-jnl-muted">
        <span>Shipping</span>
        <span>Calculated from your postal code</span>
      </div>
      <div className="mt-2 flex items-center justify-between text-sm text-jnl-muted">
        <span>Tax</span>
        <span>Calculated by destination</span>
      </div>
      <Link href="/checkout">
        <Button type="button" className="mt-6 w-full">
          Proceed to checkout
        </Button>
      </Link>
      <Link href="/shop" className="mt-3 block text-center text-sm text-jnl-muted">
        Continue shopping
      </Link>
      <p className="mt-4 text-xs text-jnl-muted">
        Secure card payment · CAD ·{" "}
        {isAuthenticated
          ? "Cart saved to your account"
          : "Guest cart — you can create an account at checkout"}
      </p>
    </div>
  );
}