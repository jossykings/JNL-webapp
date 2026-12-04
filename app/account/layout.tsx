import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal/auth";
import { AccountNav } from "@/components/account/account-nav";
import { SignOutButton } from "@/components/shop/sign-out-button";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/account");

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Hello, {user.name.split(" ")[0]}</h1>
        <SignOutButton />
      </div>
      <AccountNav />
      <div className="mt-8">{children}</div>
    </div>
  );
}