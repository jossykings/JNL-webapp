"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  const router = useRouter();
  const { logout } = useAuth();

  async function handleClick() {
    await logout();
    router.push("/");
    router.refresh();
  }

  return (
    <Button type="button" variant="ghost" size="sm" onClick={handleClick}>
      Sign out
    </Button>
  );
}