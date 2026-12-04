"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { z } from "zod";
import { resetConfirmSchema } from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

type FormValues = z.infer<typeof resetConfirmSchema>;

export function ResetConfirmForm({ token }: { token: string }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(resetConfirmSchema),
    defaultValues: { token },
  });

  async function onSubmit(values: FormValues) {
    const res = await fetch("/api/auth/reset-confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showError(data?.error ?? "Something went wrong");
      return;
    }
    showSuccess("Password updated — sign in with your new password");
    router.push("/login");
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-sm space-y-4 px-4 py-16">
      <h1 className="text-xl font-semibold">Choose a new password</h1>
      <input type="hidden" {...register("token")} />
      <div>
        <label htmlFor="newPassword" className="block text-sm">
          New password
        </label>
        <input
          id="newPassword"
          type="password"
          {...register("newPassword")}
          className="w-full rounded-md border border-jnl-line px-3 py-2"
        />
        {errors.newPassword && (
          <p className="text-sm text-destructive">{errors.newPassword.message}</p>
        )}
      </div>
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Saving..." : "Save new password"}
      </Button>
      <p className="text-sm">
        <Link href="/login" className="font-medium text-jnl-accent">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}