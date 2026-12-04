"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { showError, showSuccess } from "@/lib/toast";

export function MarkNotificationsReadButton() {
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);

  async function handleClick() {
    setIsSaving(true);
    const res = await fetch("/api/me/notifications/read", { method: "POST" });
    setIsSaving(false);
    if (!res.ok) {
      showError("Could not mark notifications as read");
      return;
    }
    showSuccess("Marked as read");
    router.refresh();
  }

  return (
    <Button type="button" variant="outline" size="sm" disabled={isSaving} onClick={handleClick}>
      {isSaving ? "Marking..." : "Mark all as read"}
    </Button>
  );
}