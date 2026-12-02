import { z } from "zod";

const cartItemSchema = z.object({
  id: z.string(),
  qty: z.coerce.number(),
});

export const quoteRequestSchema = z.object({
  items: z.array(cartItemSchema),
  postalCode: z.string().trim().max(10).optional().default(""),
  province: z.string().trim().max(2).optional().default(""),
  method: z.string().trim().max(30).optional().default("standard"),
});

const PHONE_RE = /^[+()0-9 \-.]{7,20}$/;

export const checkoutRequestSchema = z.object({
  items: z.array(cartItemSchema),
  postalCode: z.string().trim().max(10).optional().default(""),
  province: z.string().trim().max(2).optional().default(""),
  method: z.string().trim().max(30).optional().default("standard"),
  paymentMethod: z.enum(["card", "bank"]).optional().default("card"),
  contact: z.object({
    name: z.string().trim().min(1).max(100),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(150)
      .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, "Enter a valid email address"),
    phone: z.string().trim().regex(PHONE_RE, "Enter a valid phone number"),
  }),
  address: z.object({
    street: z.string().trim().min(4).max(200),
    city: z.string().trim().min(2).max(100),
  }),
});

export const guestOrderSchema = z.object({
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(1).max(40),
  items: z.array(cartItemSchema).min(1),
});

export const sandboxConfirmSchema = z.object({
  paymentIntentId: z.string().min(1),
  outcome: z.enum(["succeed", "fail", "auth", "cancel"]).optional().default("succeed"),
});