"use server";

import { refresh } from "next/cache";
import { run } from "@/server/action";
import { requireUser } from "@/server/guard";
import { saveNote } from "@/server/notes";

/** La nota siempre es de quien tiene la sesión abierta. */
export async function saveNoteAction(date: string, text: string) {
  const user = await requireUser();
  const result = await run(() => saveNote(user.id, date, text));
  refresh();
  return result;
}
