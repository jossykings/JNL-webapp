import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { prisma } from "../prisma";
import { hashPassword } from "../auth/password";
import { getNotificationsForUser } from "./notifications";

describe("notifications DAL", () => {
  let ownerId: string;
  let otherId: string;
  let notificationId: string;

  beforeAll(async () => {
    const owner = await prisma.user.create({
      data: {
        name: "Notifications DAL Owner",
        email: `notifications-dal-owner-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    ownerId = owner.id;

    const other = await prisma.user.create({
      data: {
        name: "Notifications DAL Other",
        email: `notifications-dal-other-${Date.now()}@example.com`,
        passwordHash: hashPassword("whatever12345"),
      },
    });
    otherId = other.id;

    const notification = await prisma.notification.create({
      data: {
        userId: ownerId,
        type: "payment",
        title: "Payment received",
        body: "We received your payment for order JNL-2026-TEST.",
      },
    });
    notificationId = notification.id;
  });

  afterAll(async () => {
    await prisma.notification.delete({ where: { id: notificationId } });
    await prisma.user.deleteMany({ where: { id: { in: [ownerId, otherId] } } });
  });

  it("lists only the owner's notifications", async () => {
    const notifications = await getNotificationsForUser(ownerId);
    expect(notifications.map((n) => n.id)).toContain(notificationId);
  });

  it("returns no notifications for a different user", async () => {
    const notifications = await getNotificationsForUser(otherId);
    expect(notifications.map((n) => n.id)).not.toContain(notificationId);
  });
});