import type { PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { PAYMENT_LABEL, FULFILLMENT_LABEL } from "@/lib/orders/status";

const FAILED_PAYMENT: PaymentStatus[] = ["failed", "cancelled"];
const FAILED_FULFILLMENT: FulfillmentStatus[] = ["cancelled"];

export function OrderStatusBadges({
  paymentStatus,
  fulfillmentStatus,
}: {
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
}) {
  return (
    <span className="inline-flex gap-2">
      <span
        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
          FAILED_PAYMENT.includes(paymentStatus)
            ? "bg-destructive/10 text-destructive"
            : "bg-jnl-navy/10 text-jnl-navy"
        }`}
      >
        {PAYMENT_LABEL[paymentStatus]}
      </span>
      <span
        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
          FAILED_FULFILLMENT.includes(fulfillmentStatus)
            ? "bg-destructive/10 text-destructive"
            : "bg-jnl-navy/10 text-jnl-navy"
        }`}
      >
        {FULFILLMENT_LABEL[fulfillmentStatus]}
      </span>
    </span>
  );
}