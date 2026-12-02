import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/register-form";
import { safeCallbackUrl } from "@/lib/security/safe-redirect";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;
  return <RegisterForm callbackUrl={safeCallbackUrl(callbackUrl)} />;
}