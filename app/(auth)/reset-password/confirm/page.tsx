import type { Metadata } from "next";
import { ResetConfirmForm } from "@/components/auth/reset-confirm-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return <ResetConfirmForm token={token ?? ""} />;
}