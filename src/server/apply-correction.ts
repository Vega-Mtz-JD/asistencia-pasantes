import { and, asc, eq } from "drizzle-orm";
import type { Tx } from "@/db";
import { marks } from "@/db/schema";
import type { Proposed } from "@/lib/correction";
import { laPazTime } from "@/lib/time";
import type { MarkKind } from "@/lib/workday";
import { isValid } from "./attendance";

/** Anula las marcas que sobran y agrega las que faltan. La que no cambia sigue siendo la misma. */
export async function applyCorrection(
  tx: Tx, correctionId: string, day: { id: string; date: string }, proposed: Proposed,
): Promise<void> {
  const current = await tx
    .select({ id: marks.id, kind: marks.kind, at: marks.markedAt })
    .from(marks)
    .where(and(eq(marks.workdayId, day.id), isValid))
    .orderBy(asc(marks.markedAt));
  const wanted = new Map<string, { kind: MarkKind; time: string }>();
  const want = (kind: MarkKind, time: string) => wanted.set(`${kind} ${time}`, { kind, time });
  for (const { start, end } of proposed) {
    want("in", start);
    if (end) want("out", end);
  }
  for (const { id, kind, at } of current)
    if (!wanted.delete(`${kind} ${laPazTime(at)}`))
      await tx.update(marks).set({ voidedBy: correctionId }).where(eq(marks.id, id));
  for (const { kind, time } of wanted.values())
    await tx.insert(marks).values({
      workdayId: day.id, kind, markedAt: new Date(`${day.date}T${time}:00-04:00`),
      requestId: crypto.randomUUID(), correctionId,
    });
}
