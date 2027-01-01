"use server";

import { refresh } from "next/cache";
import type { Decision, Reason } from "@/lib/day";
import { run, type ActionResult } from "@/server/action";
import { decideCorrection } from "@/server/corrections";
import { requireUser } from "@/server/guard";
import { acceptAll, decide, type DayChoice, type DayRef } from "@/server/review";

/** Siempre actualiza la lista: un error suele ser porque algo cambió. */
async function asSupervisor<T>(work: (supervisorId: string) => Promise<T>): Promise<ActionResult<T>> {
  const user = await requireUser("supervisor");
  const result = await run(() => work(user.id));
  refresh();
  return result;
}

export async function acceptAllAction(internId: string, seen: DayRef[]) {
  return asSupervisor((id) => acceptAll(id, internId, seen));
}

export async function decideAction(
  internId: string,
  days: DayChoice[],
  input: { decision: Decision; reason?: Reason; comment?: string },
) {
  return asSupervisor((id) => decide(id, internId, days, input));
}

export async function decideCorrectionAction(
  correctionId: string,
  input: { accept: boolean; comment?: string },
) {
  return asSupervisor((id) => decideCorrection(id, correctionId, input));
}
