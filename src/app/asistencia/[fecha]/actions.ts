"use server";

import { refresh } from "next/cache";
import type { Proposed } from "@/lib/correction";
import { run } from "@/server/action";
import { requestCorrection, respond, withdrawCorrection } from "@/server/corrections";
import { requireUser } from "@/server/guard";
import type { DayRef } from "@/server/review";

async function asIntern(work: (internId: string) => Promise<void>) {
  const user = await requireUser("intern");
  const result = await run(() => work(user.id));
  refresh();
  return result;
}

/** Con `null`, el pasante dice que es correcto. */
export async function respondAction(day: DayRef, text: string | null) {
  return asIntern((id) => respond(id, day, text));
}

export async function requestCorrectionAction(
  date: string,
  input: { proposed: Proposed; reason: string; description: string; version: number | null },
) {
  return asIntern((id) => requestCorrection(id, date, input));
}

export async function withdrawCorrectionAction(correctionId: string) {
  return asIntern((id) => withdrawCorrection(id, correctionId));
}
