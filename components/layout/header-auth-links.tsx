"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";

export function HeaderAuthLinks() {
  const { user, logout } = useAuth();
  const router = useRouter();

  async function handleSignOut() {
    await logout();
    router.push("/");
    router.refresh();
  }

  if (!user) {
    return (
      <>
        <Link href="/login" className="text-sm">
          Login
        </Link>
        <Link href="/register" className="text-sm">
          Register
        </Link>
      </>
    );
  }

  return (
    <>
      <Link href="/account" className="text-sm">
        Account
      </Link>
      <button type="button" onClick={handleSignOut} className="text-sm">
        Sign out
      </button>
    </>
  );
}