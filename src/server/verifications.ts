import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { areas, interns, marks, user, verifications, workdays } from "@/db/schema";
import { laPazDate } from "@/lib/time";
import type { MarkKind } from "@/lib/workday";
import { isValid, marksOf, type MarkView } from "./attendance";
import { UserError } from "./errors";

const DAY = 24 * 60 * 60_000;
const UNAVAILABLE = "Esa cuenta no está activa o le faltan datos.";

const findIntern = async (internId: string) =>
  (await db
    .select({ name: user.name, areaName: areas.name })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .innerJoin(areas, eq(areas.id, interns.areaId))
    .where(and(eq(interns.userId, internId), eq(user.active, true))))[0];

const lastMark = async (internId: string, now: Date) =>
  (await db
    .select({ id: marks.id })
    .from(marks)
    .innerJoin(workdays, eq(workdays.id, marks.workdayId))
    .where(and(eq(workdays.internId, internId), eq(workdays.date, laPazDate(now)), isValid))
    .orderBy(desc(marks.markedAt))
    .limit(1))[0];

const verifiedAt = async (markId: string, verifierId: string) =>
  (await db
    .select({ at: verifications.verifiedAt })
    .from(verifications)
    .where(and(eq(verifications.markId, markId), eq(verifications.verifierId, verifierId))))[0]?.at;

/** Lo que ve quien escaneó a un pasante, o null si no se lo puede verificar. */
export async function getScanned(
  internId: string,
  viewerId: string,
  now = new Date(),
): Promise<{ name: string; areaName: string; last: MarkView | null; verifiedAt: Date | null } | null> {
  const intern = await findIntern(internId);
  if (!intern) return null;
  const last = await lastMark(internId, now);
  const today = last ? await marksOf(db, internId, laPazDate(now)) : [];
  return {
    ...intern,
    last: today.at(-1) ?? null,
    verifiedAt: (last && (await verifiedAt(last.id, viewerId))) ?? null,
  };
}

/** Confirma que vio al pasante. Repetirlo conserva la primera hora. */
export async function verify(
  verifierId: string,
  internId: string,
  now = new Date(),
): Promise<{ at: Date }> {
  if (verifierId === internId) throw new UserError("No puedes verificar tu propia asistencia.");
  const intern = await findIntern(internId);
  if (!intern) throw new UserError(UNAVAILABLE);
  const last = await lastMark(internId, now);
  if (!last)
    throw new UserError(`${intern.name.split(" ")[0]} todavía no marcó hoy. Pídele que marque primero.`);
  await db
    .insert(verifications)
    .values({ markId: last.id, verifierId, verifiedAt: now })
    .onConflictDoNothing();
  return { at: (await verifiedAt(last.id, verifierId))! };
}

/** Las verificaciones que hizo esa persona en los últimos 30 días, de la más reciente a la más antigua. */
export async function listVerified(
  verifierId: string,
  now = new Date(),
): Promise<{ at: Date; name: string; areaName: string; kind: MarkKind }[]> {
  return db
    .select({ at: verifications.verifiedAt, name: user.name, areaName: areas.name, kind: marks.kind })
    .from(verifications)
    .innerJoin(marks, eq(marks.id, verifications.markId))
    .innerJoin(workdays, eq(workdays.id, marks.workdayId))
    .innerJoin(interns, eq(interns.userId, workdays.internId))
    .innerJoin(user, eq(user.id, interns.userId))
    .innerJoin(areas, eq(areas.id, interns.areaId))
    .where(and(eq(verifications.verifierId, verifierId), gte(verifications.verifiedAt, new Date(now.getTime() - 30 * DAY))))
    .orderBy(desc(verifications.verifiedAt));
}
