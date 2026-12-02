"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { resetConfirmSchema } from "@/lib/calidations/auth";
import { Button } from "@/components/ui/button";

type FormValues = z.infer<typeof resetConfirmSchema>;

export function ResetConfirmForm({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(resetConfirmSchema),
    defaultValues: { token },
  });

  async function onSubmit(values: FormValues) {
    setError(null);
    const res = await fetch("/api/auth/reset-confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Something went wrong");
      return;
    }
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
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Saving..." : "Save new password"}
      </Button>
    </form>
  );
}
