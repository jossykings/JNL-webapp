"use client";

import { Button } from "@/components/ui/button";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Something went wrong.</h1>
      <Button type="button" variant="link" className="mt-4" onClick={() => reset()}>
        Try again
      </Button>
    </div>
  );
}
