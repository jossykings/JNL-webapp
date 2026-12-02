import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "./webhook-verify";

const SECRET = "whsec_test_secret";

function sign(payload: string, timestamp: number, secret = SECRET): string {
  const signature = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  return `t=${timestamp},v1=${signature}`;
}

describe("verifyWebhookSignature", () => {
  it("accepts a correctly signed, fresh payload", () => {
    const payload = JSON.stringify({ id: "evt_1", type: "payment_intent.succeeded" });
    const header = sign(payload, Math.floor(Date.now() / 1000));
    const event = verifyWebhookSignature(payload, header, SECRET);
    expect(event).toEqual({ id: "evt_1", type: "payment_intent.succeeded" });
  });

  it("rejects a payload signed with the wrong secret", () => {
    const payload = JSON.stringify({ id: "evt_1", type: "payment_intent.succeeded" });
    const header = sign(payload, Math.floor(Date.now() / 1000), "wrong_secret");
    expect(() => verifyWebhookSignature(payload, header, SECRET)).toThrow();
  });

  it("rejects a tampered payload (signature no longer matches)", () => {
    const original = JSON.stringify({ id: "evt_1", type: "payment_intent.succeeded" });
    const header = sign(original, Math.floor(Date.now() / 1000));
    const tampered = JSON.stringify({ id: "evt_1", type: "payment_intent.payment_failed" });
    expect(() => verifyWebhookSignature(tampered, header, SECRET)).toThrow();
  });

  it("rejects a timestamp outside the tolerance window", () => {
    const payload = JSON.stringify({ id: "evt_1", type: "payment_intent.succeeded" });
    const staleTimestamp = Math.floor(Date.now() / 1000) - 400;
    const header = sign(payload, staleTimestamp);
    expect(() => verifyWebhookSignature(payload, header, SECRET, 300)).toThrow();
  });

  it("rejects a missing signature header", () => {
    const payload = JSON.stringify({ id: "evt_1", type: "payment_intent.succeeded" });
    expect(() => verifyWebhookSignature(payload, null, SECRET)).toThrow();
  });

  it("rejects a malformed header with no v1 component", () => {
    const payload = JSON.stringify({ id: "evt_1", type: "payment_intent.succeeded" });
    expect(() => verifyWebhookSignature(payload, "t=12345", SECRET)).toThrow();
  });

  it("rejects a payload that isn't a well-formed event object", () => {
    const payload = JSON.stringify({ foo: "bar" });
    const header = sign(payload, Math.floor(Date.now() / 1000));
    expect(() => verifyWebhookSignature(payload, header, SECRET)).toThrow();
  });
});