"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { messageSchema } from "@/lib/validations/contact";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

type FormValues = z.infer<typeof messageSchema>;

export function MessageForm() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<z.input<typeof messageSchema>, unknown, FormValues>({
    resolver: zodResolver(messageSchema),
  });

  async function onSubmit(values: FormValues) {
    const res = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      showError(data.error ?? "Something went wrong");
      return;
    }
    showSuccess("Message sent. Thank you!");
    reset();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <h3 className="font-semibold">Send a message</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <input
          placeholder="Name"
          {...register("name")}
          className="rounded-md border border-jnl-line px-3 py-2"
        />
        <input
          type="email"
          placeholder="Your email"
          {...register("email")}
          className="rounded-md border border-jnl-line px-3 py-2"
        />
      </div>
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        {...register("honeypot")}
        className="hidden"
      />
      <textarea
        rows={3}
        placeholder="How can we help?"
        {...register("body")}
        className="w-full rounded-md border border-jnl-line px-3 py-2"
      />
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Sending..." : "Send message"}
      </Button>
    </form>
  );
}