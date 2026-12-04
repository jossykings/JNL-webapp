"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { z } from "zod";
import { loginSchema } from "@/lib/validations/auth";
import { safeCallbackUrl } from "@/lib/security/safe-redirect";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";

type FormValues = z.infer<typeof loginSchema>;

export function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const { login } = useAuth();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: FormValues) {
    const result = await login(values);
    if (!result.ok) return;
    router.push(safeCallbackUrl(callbackUrl));
    router.refresh();
  }

  const registerHref = `/register${callbackUrl ? `?callbackUrl=${encodeURIComponent(callbackUrl)}` : ""}`;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-sm space-y-4 px-4 py-16">
      <h1 className="text-xl font-semibold">Sign in</h1>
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
      <div>
        <label htmlFor="password" className="block text-sm">
          Password
        </label>
        <input
          id="password"
          type="password"
          {...register("password")}
          className="w-full rounded-md border border-jnl-line px-3 py-2"
        />
        {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
      </div>
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? "Signing in..." : "Sign in"}
      </Button>
      <div className="space-y-1 text-sm">
        <p>
          Don&apos;t have an account?{" "}
          <Link href={registerHref} className="font-medium text-jnl-accent">
            Create one
          </Link>
        </p>
        <p>
          <Link href="/reset-password" className="font-medium text-jnl-accent">
            Forgot your password?
          </Link>
        </p>
      </div>
    </form>
  );
}