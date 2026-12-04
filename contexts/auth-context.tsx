"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { mergeGuestCartAfterAuth } from "@/lib/cart-merge";
import { showError, showSuccess } from "@/lib/toast";

export type AuthUser = { id: string; name: string; email: string; phone: string };

export type AuthResult = { ok: true } | { ok: false; error: string };

type AuthContextValue = {
  user: AuthUser | null;
  login: (values: { email: string; password: string }) => Promise<AuthResult>;
  register: (values: { name: string; email: string; password: string }) => Promise<AuthResult>;
  logout: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  initialUser,
  children,
}: {
  initialUser: AuthUser | null;
  children: ReactNode;
}) {
  const [user, setUser] = useState<AuthUser | null>(initialUser);

  const login = useCallback(
    async (values: { email: string; password: string }): Promise<AuthResult> => {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const error = data?.error ?? "Something went wrong";
        showError(error);
        return { ok: false, error };
      }
      setUser(data.user);
      await mergeGuestCartAfterAuth();
      return { ok: true };
    },
    []
  );

  const register = useCallback(
    async (values: { name: string; email: string; password: string }): Promise<AuthResult> => {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const error = data?.error ?? "Something went wrong";
        showError(error);
        return { ok: false, error };
      }
      setUser(data.user);
      await mergeGuestCartAfterAuth();
      return { ok: true };
    },
    []
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    showSuccess("Signed out");
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, register, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}