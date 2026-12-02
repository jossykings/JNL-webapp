import { z } from "zod";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const messageSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(150)
    .regex(EMAIL_RE, "Enter a valid email address"),
  body: z.string().trim().min(1),
  honeypot: z.string().optional().default(""),
});

export const quoteSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().toLowerCase().max(150).optional().default(""),
    phone: z.string().trim().max(40).optional().default(""),
    company: z.string().trim().max(120).optional().default(""),
    service: z.string().trim().max(80).optional().default(""),
    province: z.string().trim().max(2).optional().default(""),
    timeline: z.string().trim().max(60).optional().default(""),
    details: z.string().trim().min(1),
    honeypot: z.string().optional().default(""),
  })
  .refine((data) => data.email !== "" || data.phone !== "", {
    message: "Provide an email or phone number so we can reach you",
    path: ["email"],
  })
  .refine((data) => data.email === "" || EMAIL_RE.test(data.email), {
    message: "Enter a valid email address",
    path: ["email"],
  });