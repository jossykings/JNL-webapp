"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function MarkNotificationsReadButton() {
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);

  async function handleClick() {
    setIsSaving(true);
    await fetch("/api/me/notifications/read", { method: "POST" });
    setIsSaving(false);
    router.refresh();
  }

  return (
    <Button type="button" variant="outline" size="sm" disabled={isSaving} onClick={handleClick}>
      {isSaving ? "Marking..." : "Mark all as read"}
    </Button>
  );
}