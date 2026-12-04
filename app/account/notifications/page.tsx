import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/dal/auth";
import { getNotificationsForUser } from "@/lib/dal/notifications";
import { MarkNotificationsReadButton } from "@/components/account/mark-notifications-read-button";

export default async function AccountNotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/account/notifications");

  const notifications = await getNotificationsForUser(user.id);

  if (notifications.length === 0) {
    return (
      <div className="rounded-lg border border-jnl-line p-12 text-center">
        <p className="text-lg font-semibold">No notifications yet</p>
      </div>
    );
  }

  return (
    <div>
      <div className="space-y-2">
        {notifications.map((notification) => (
          <div
            key={notification.id}
            className={`rounded-lg border p-4 text-sm ${
              notification.read ? "border-jnl-line" : "border-jnl-accent bg-jnl-accent/5"
            }`}
          >
            <div className="flex items-center justify-between gap-4">
              <p className="font-semibold">{notification.title}</p>
              <p className="whitespace-nowrap text-jnl-muted">
                {notification.createdAt.toLocaleDateString("en-CA")}
              </p>
            </div>
            <p className="mt-1 text-jnl-muted">{notification.body}</p>
          </div>
        ))}
      </div>
      <div className="mt-4">
        <MarkNotificationsReadButton />
      </div>
    </div>
  );
}