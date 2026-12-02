import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export async function logAudit(entry: {
  actor: string;
  actorId?: string;
  role?: string;
  action: string;
  target?: string;
  targetId?: string;
  ip?: string;
  meta?: Record<string, unknown>;
}) {
  await prisma.auditLog.create({
    data: {
      actor: entry.actor,
      actorId: entry.actorId ?? "",
      role: entry.role ?? "",
      action: entry.action,
      target: entry.target ?? "",
      targetId: entry.targetId ?? "",
      ip: entry.ip ?? "",
      meta: entry.meta as Prisma.InputJsonValue | undefined,
    },
  });
}