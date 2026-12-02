import { describe, expect, it } from "vitest";
import { messageSchema, quoteSchema } from "./contact";

describe("messageSchema", () => {
  it("accepts a valid message", () => {
    const result = messageSchema.safeParse({
      name: "Jane",
      email: "jane@example.com",
      body: "Hello there",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a missing body", () => {
    const result = messageSchema.safeParse({ name: "Jane", email: "jane@example.com", body: "" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email", () => {
    const result = messageSchema.safeParse({ name: "Jane", email: "not-an-email", body: "Hi" });
    expect(result.success).toBe(false);
  });

  it("defaults the honeypot field to an empty string when omitted", () => {
    const result = messageSchema.safeParse({ name: "Jane", email: "jane@example.com", body: "Hi" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.honeypot).toBe("");
    }
  });
});

describe("quoteSchema", () => {
  it("accepts a submission with only an email, no phone", () => {
    const result = quoteSchema.safeParse({
      name: "Jane",
      email: "jane@example.com",
      details: "Need a quote for valves",
    });
    expect(result.success).toBe(true);
  });

  it("accepts a submission with only a phone, no email", () => {
    const result = quoteSchema.safeParse({
      name: "Jane",
      phone: "+1 416 555 0134",
      details: "Need a quote for valves",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a submission with neither email nor phone", () => {
    const result = quoteSchema.safeParse({ name: "Jane", details: "Need a quote" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email only when an email was actually provided", () => {
    const result = quoteSchema.safeParse({
      name: "Jane",
      email: "not-an-email",
      details: "Need a quote",
    });
    expect(result.success).toBe(false);
  });

  it("rejects missing details", () => {
    const result = quoteSchema.safeParse({ name: "Jane", email: "jane@example.com", details: "" });
    expect(result.success).toBe(false);
  });
});