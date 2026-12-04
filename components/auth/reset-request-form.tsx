"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import type { z } from "zod";
import { resetRequestSchema } from "@/lib/validations/auth";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

type FormValues = z.infer<typeof resetRequestSchema>;

export function ResetRequestForm() {
  const [status, setStatus] = useState<"idle" | "sent">("idle");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(resetRequestSchema) });

  async function onSubmit(values: FormValues) {
    const res = await fetch("/api/auth/reset-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showError(data?.error ?? "Something went wrong");
      return;
    }
    showSuccess("Reset link sent — check your inbox");
    setStatus("sent");
  }

  if (status === "sent") {
    return (
      <div className="mx-auto max-w-sm px-4 py-16">
        <p>If that email has an account, a reset link is on its way.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-sm space-y-4 px-4 py-16">
      <h1 className="text-xl font-semibold">Reset your password</h1>
      <div>
        <label htmlFor="email" className="block text-sm">
          Email
        </label>
        <input
          id="email"
          type="email"
          {...register("email")}
          className="w-full rounded-md border border-jnl-line px-3 py-2"
        />
        {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
      </div>
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Sending..." : "Send reset link"}
      </Button>
      <p className="text-sm">
        Remembered it?{" "}
        <Link href="/login" className="font-medium text-jnl-accent">
          Sign in
        </Link>
      </p>
    </form>
  );
}