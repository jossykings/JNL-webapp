import { prisma } from "../prisma";
import { getStripeClient } from "./stripe-client";

export async function getOrCreateStripeCustomer(userId: string): Promise<string> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("Unknown user");
  if (user.providerCustomerId) return user.providerCustomerId;

  const stripe = getStripeClient();
  const customer = await stripe.customers.create({
    email: user.email,
    name: user.name,
    metadata: { userId: user.id },
  });
  await prisma.user.update({ where: { id: userId }, data: { providerCustomerId: customer.id } });
  return customer.id;
}

export async function createStripePaymentIntent({
  orderId,
  amountCents,
  currency,
  customerId,
  description,
  receiptEmail,
}: {
  orderId: string;
  amountCents: number;
  currency: string;
  customerId: string;
  description: string;
  receiptEmail: string;
}): Promise<{ id: string; clientSecret: string; status: string }> {
  const stripe = getStripeClient();
  const intent = await stripe.paymentIntents.create(
    {
      amount: amountCents,
      currency,
      customer: customerId,
      automatic_payment_methods: { enabled: true },
      metadata: { orderId },
      description,
      receipt_email: receiptEmail || undefined,
    },
    { idempotencyKey: `pi_${orderId}` }
  );
  return { id: intent.id, clientSecret: intent.client_secret ?? "", status: intent.status };
}

export async function retrieveStripePaymentIntent(
  id: string
): Promise<{ status: string; lastError: string }> {
  const stripe = getStripeClient();
  const intent = await stripe.paymentIntents.retrieve(id);
  return { status: intent.status, lastError: intent.last_payment_error?.message ?? "" };
}

export async function cancelStripePaymentIntent(id: string): Promise<void> {
  const stripe = getStripeClient();
  await stripe.paymentIntents.cancel(id);
}