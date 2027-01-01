import { and, eq, gte, lte } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notes } from "@/db/schema";
import { datesOf } from "@/lib/month";
import { UserError } from "./errors";
import { note } from "./review";

/** Las notas propias de un mes AAAA-MM, por fecha. Solo se piden con la cuenta de quien las escribió. */
export async function getNotes(userId: string, month: string): Promise<Record<string, string>> {
  const dates = datesOf(month);
  const rows = await db
    .select({ date: notes.date, text: notes.text })
    .from(notes)
    .where(and(eq(notes.userId, userId), gte(notes.date, dates[0]), lte(notes.date, dates.at(-1)!)));
  return Object.fromEntries(rows.map(({ date, text }) => [date, text]));
}

/** Guarda la nota de un día. Vacía la borra. No queda en la auditoría porque es personal. */
export async function saveNote(userId: string, date: string, text: string): Promise<void> {
  if (!z.iso.date().safeParse(date).success) throw new UserError("Recarga la página e intenta de nuevo.");
  const parsed = note.safeParse(text);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  if (parsed.data)
    await db.insert(notes).values({ userId, date, text: parsed.data })
      .onConflictDoUpdate({ target: [notes.userId, notes.date], set: { text: parsed.data, updatedAt: new Date() } });
  else await db.delete(notes).where(and(eq(notes.userId, userId), eq(notes.date, date)));
}
