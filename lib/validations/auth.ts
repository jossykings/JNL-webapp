import { z } from "zod";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const email = () =>
  z
    .string()
    .trim()
    .toLowerCase()
    .max(150)
    .regex(EMAIL_RE, "Enter a valid email address");

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: email(),
  password: z.string().min(8),
});

export const loginSchema = z.object({
  email: email(),
  password: z.string().min(1),
});

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

export const resetRequestSchema = z.object({
  email: email(),
});

export const resetConfirmSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().toLowerCase().max(150).optional().default(""),
  password: z.string().min(1),
});

export const staffCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: email(),
  password: z.string().min(8),
  role: z.enum(["admin", "super"]).optional().default("admin"),
});