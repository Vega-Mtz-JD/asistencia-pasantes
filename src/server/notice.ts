import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { logAudit } from "./audit";

/** Si todavía no leyó qué se guarda y quién lo ve. */
export async function needsNotice(userId: string): Promise<boolean> {
  return (await db.$count(user, and(eq(user.id, userId), isNull(user.noticeSeenAt)))) > 0;
}

/** Anota cuándo lo leyó. Repetirlo conserva la primera fecha. */
export async function seenNotice(userId: string, now = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    const changed = await tx
      .update(user).set({ noticeSeenAt: now })
      .where(and(eq(user.id, userId), isNull(user.noticeSeenAt)))
      .returning({ id: user.id });
    if (changed.length)
      await logAudit(tx, {
        actorId: userId, action: "notice.seen", entity: "user", entityId: userId, after: { at: now },
      });
  });
}
