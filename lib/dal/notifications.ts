import { prisma } from "../prisma";

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  orderId: string | null;
  read: boolean;
  createdAt: Date;
};

export async function getNotificationsForUser(userId: string): Promise<NotificationItem[]> {
  const notifications = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  return notifications.map((notification) => ({
    id: notification.id,
    type: notification.type,
    title: notification.title,
    body: notification.body,
    orderId: notification.orderId,
    read: notification.read,
    createdAt: notification.createdAt,
  }));
}