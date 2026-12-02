import { createHmac, timingSafeEqual } from "node:crypto";

export type WebhookEventShape = { id: string; type: string; [key: string]: unknown };

export function verifyWebhookSignature(
  payload: string,
  header: string | null,
  secret: string,
  toleranceSeconds = 300
): WebhookEventShape {
  if (!header) throw new Error("Missing signature");

  const parts = header.split(",").reduce<Record<string, string[]>>((acc, part) => {
    const i = part.indexOf("=");
    if (i > 0) {
      const key = part.slice(0, i).trim();
      (acc[key] ??= []).push(part.slice(i + 1).trim());
    }
    return acc;
  }, {});

  const timestamp = Number(parts.t?.[0]);
  if (!Number.isFinite(timestamp)) throw new Error("Bad signature header");
  if (Math.abs(Date.now() / 1000 - timestamp) > toleranceSeconds) {
    throw new Error("Signature timestamp outside tolerance");
  }

  const expected = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  const candidates = parts.v1 ?? [];
  const ok = candidates.some((candidate) => {
    const a = Buffer.from(candidate, "utf8");
    const b = Buffer.from(expected, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  });
  if (!ok) throw new Error("Invalid signature");

  const event = JSON.parse(payload) as Partial<WebhookEventShape>;
  if (!event || typeof event.id !== "string" || typeof event.type !== "string") {
    throw new Error("Bad event payload");
  }
  return event as WebhookEventShape;
}