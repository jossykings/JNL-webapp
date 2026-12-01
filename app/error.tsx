"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Something went wrong.</h1>
      <button type="button" onClick={() => reset()} className="mt-4 underline">
        Try again
      </button>
    </div>
  );
}
