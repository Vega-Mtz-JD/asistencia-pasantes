import type { Db, Tx } from "@/db";
import { auditLogs } from "@/db/schema";

export async function logAudit(
  tx: Db | Tx,
  entry: {
    actorId: string | null;
    action: string;
    entity: string;
    entityId: string;
    before?: unknown;
    after?: unknown;
  },
): Promise<void> {
  await tx.insert(auditLogs).values(entry);
}
