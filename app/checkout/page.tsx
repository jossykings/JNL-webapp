"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useCartStore } from "@/stores/cart";
import { AddressForm, type AddressFormValues } from "@/components/checkout/address-form";
import { CheckoutSummary } from "@/components/checkout/checkout-summary";
import { SandboxPaymentPanel } from "@/components/checkout/sandbox-payment-panel";
import { StripePaymentPanel } from "@/components/checkout/stripe-payment-panel";
import { PaymentMethodChoice, type PaymentMethodValue } from "@/components/checkout/payment-method-choice";

type QuoteState = {
  subtotalCents: number;
  shippingCents: number;
  shippingLabel: string;
  taxCents: number;
  taxLabel: string;
  totalCents: number;
  addressReady: boolean;
  error: string;
};

const EMPTY_QUOTE: QuoteState = {
  subtotalCents: 0,
  shippingCents: 0,
  shippingLabel: "",
  taxCents: 0,
  taxLabel: "",
  totalCents: 0,
  addressReady: false,
  error: "",
};

type OrderState = {
  id: string;
  mode: "sandbox" | "stripe" | "pay_later";
  paymentIntentId: string;
  clientSecret: string;
  publishableKey: string;
};

export default function CheckoutPage() {
  const router = useRouter();
  const items = useCartStore((state) => state.items);
  const [address, setAddress] = useState<AddressFormValues>({
    name: "",
    email: "",
    phone: "",
    street: "",
    city: "",
    province: "",
    postalCode: "",
  });
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodValue>("card");
  const [quoteState, setQuoteState] = useState<QuoteState>(EMPTY_QUOTE);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderState | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const refreshQuote = useCallback(async (values: AddressFormValues) => {
    if (items.length === 0) return;
    const res = await fetch("/api/checkout/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items, postalCode: values.postalCode, province: values.province }),
    });
    const data = await res.json();
    setQuoteState(data);
  }, [items]);

  useEffect(() => {
    // Re-fetches the live shipping/tax quote from the server whenever the
    // address changes -- synchronizing with an external system (the API),
    // not deriving state that could be computed locally.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshQuote(address);
  }, [address, refreshQuote]);

  async function handlePlaceOrder() {
    setCheckoutError(null);
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({
        items,
        postalCode: address.postalCode,
        province: address.province,
        method: "standard",
        paymentMethod,
        contact: { name: address.name, email: address.email, phone: address.phone },
        address: { street: address.street, city: address.city },
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setCheckoutError(data.error ?? "Something went wrong");
      return;
    }

    if (data.mode === "pay_later") {
      useCartStore.getState().clear();
      router.push(`/account/orders/${data.order.id}`);
      return;
    }

    setOrder({
      id: data.order.id,
      mode: data.mode,
      paymentIntentId: data.paymentIntentId,
      clientSecret: data.clientSecret,
      publishableKey: data.publishableKey ?? "",
    });
  }

  async function handleConfirmed(status: string) {
    if (!order) return;

    if (status === "succeeded") {
      // The client's "succeeded" result is never trusted on its own -- sync
      // re-retrieves the PaymentIntent server-side and only then flips the
      // order to paid. The order page always re-fetches fresh server truth
      // regardless, so navigation happens either way.
       const res = await fetch(`/api/checkout/${order.id}/sync`, { method: "POST" });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.order?.paymentStatus === "paid") {
        useCartStore.getState().clear();
      }
      router.push(`/account/orders/${order.id}`);
      return;
    }

    if (status === "requires_action") {
      setCheckoutError(
        "Your bank needs a moment to confirm this payment. Check the order page shortly."
      );
      return;
    }

    if (status === "canceled") {
      setCheckoutError("This payment was cancelled. Start again when you're ready.");
      setOrder(null);
      setIdempotencyKey(crypto.randomUUID());
      return;
    }

    // requires_payment_method -- the card was declined. The order and its
    // PaymentIntent are still alive, so leave the panel up for a retry.
    setCheckoutError("Your card was declined. Please try again.");
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-lg font-semibold">Your cart is empty</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="mb-6 text-2xl font-semibold">Checkout</h1>
      <div className="grid gap-8 lg:grid-cols-[1.6fr_0.9fr]">
        <div className="space-y-6">
          <AddressForm defaultValues={address} onChange={setAddress} />
          {!order && <PaymentMethodChoice value={paymentMethod} onChange={setPaymentMethod} />}
          {order?.mode === "sandbox" && (
            <SandboxPaymentPanel paymentIntentId={order.paymentIntentId} onConfirmed={handleConfirmed} />
          )}
          {order?.mode === "stripe" && (
            <StripePaymentPanel
              publishableKey={order.publishableKey}
              clientSecret={order.clientSecret}
              onConfirmed={handleConfirmed}
            />
          )}
        </div>
        <div className="space-y-4">
          <CheckoutSummary {...quoteState} />
          {checkoutError && (
            <p role="alert" className="text-sm text-destructive">
              {checkoutError}
            </p>
          )}
          {!order && (
            <button
              type="button"
              onClick={handlePlaceOrder}
              className="w-full rounded-md bg-jnl-accent px-5 py-2.5 font-medium text-white"
            >
              {paymentMethod === "bank" ? "Place order" : "Continue to payment"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}