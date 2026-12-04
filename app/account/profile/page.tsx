import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal/auth";
import { ProfileForm } from "@/components/account/profile-form";
import { PasswordForm } from "@/components/account/password-form";

export default async function AccountProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/account/profile");

  return (
    <div>
      <ProfileForm defaultName={user.name} defaultPhone={user.phone} />
      <PasswordForm />
    </div>
  );
}