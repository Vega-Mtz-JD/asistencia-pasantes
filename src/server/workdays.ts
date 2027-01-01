import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db, type Db, type Tx } from "@/db";
import { holidays, interns, schedules, user, workdays } from "@/db/schema";
import type { DaySchedule } from "@/lib/day";
import { addDays, laPazDate, weekdayOf } from "@/lib/time";

export const hasPendingCorrection = sql<boolean>`exists (
  select 1 from corrections where corrections.workday_id = workdays.id and corrections.status = 'pending'
)`;

/**
 * Si un día se muestra: tiene marcas, ya se decidió algo, o se esperaba al pasante.
 * La consulta debe unir `interns`.
 */
export const isVisible = sql<boolean>`(
  workdays.status <> 'pending'
  or exists (select 1 from marks where marks.workday_id = workdays.id and marks.voided_by is null)
  or ${hasPendingCorrection}
  or (
    workdays.schedule is not null
    and workdays.date >= interns.start_date
    and (interns.end_date is null or workdays.date <= interns.end_date)
    and not exists (select 1 from holidays where holidays.date = workdays.date)
  )
)`;

/** Desde cuándo puede completar días: el inicio de su pasantía, aunque la cuenta sea posterior. */
export const sinceOf = (startDate: string, createdAt: Date): string => {
  const created = laPazDate(createdAt);
  return startDate < created ? startDate : created;
};

/** Los tramos del horario actual, por día de la semana. */
export async function weekOf(tx: Db | Tx, internId: string): Promise<Map<number, DaySchedule["blocks"]>> {
  const blocks = await tx
    .select().from(schedules).where(eq(schedules.internId, internId)).orderBy(asc(schedules.startTime));
  const byWeekday = new Map<number, DaySchedule["blocks"]>();
  for (const { weekday, startTime, endTime } of blocks)
    byWeekday.set(weekday, [
      ...(byWeekday.get(weekday) ?? []),
      { startTime: startTime.slice(0, 5), endTime: endTime.slice(0, 5) },
    ]);
  return byWeekday;
}

/** Los tramos que le tocan un día según su horario actual. Vacío en feriado o fuera de su pasantía. */
export async function blocksOn(internId: string, date: string): Promise<DaySchedule["blocks"]> {
  const [week, [intern], free] = await Promise.all([
    weekOf(db, internId),
    db.select({ start: interns.startDate, end: interns.endDate }).from(interns).where(eq(interns.userId, internId)),
    db.$count(holidays, eq(holidays.date, date)),
  ]);
  if (!intern || free || date < intern.start || (intern.end && date > intern.end)) return [];
  return week.get(weekdayOf(date)) ?? [];
}

/**
 * El horario que le habría tocado un día anterior a que el sistema lo conociera: el actual.
 * Nulo desde entonces, porque esos días guardan el suyo.
 */
export async function earlierSchedules(
  from: Db | Tx,
  internId: string,
): Promise<(date: string) => DaySchedule | null> {
  const [intern] = await from
    .select({ trackedFrom: interns.trackedFrom, toleranceMinutes: interns.toleranceMinutes, createdAt: user.createdAt })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .where(eq(interns.userId, internId));
  const known = intern.trackedFrom ?? laPazDate(intern.createdAt);
  const week = await weekOf(from, internId);
  return (date) => {
    const blocks = date < known ? week.get(weekdayOf(date)) : undefined;
    return blocks ? { toleranceMinutes: intern.toleranceMinutes, blocks } : null;
  };
}

/** Si hoy marcó, guarda el horario de hoy sin esperar a mañana. Para antes de desactivarlo. */
export async function saveToday(tx: Tx, internId: string, now: Date): Promise<void> {
  const today = laPazDate(now);
  const blocks = (await weekOf(tx, internId)).get(weekdayOf(today));
  const [intern] = await tx
    .select({ toleranceMinutes: interns.toleranceMinutes }).from(interns).where(eq(interns.userId, internId));
  if (blocks && intern)
    await tx
      .update(workdays)
      .set({ schedule: { toleranceMinutes: intern.toleranceMinutes, blocks } })
      .where(and(eq(workdays.internId, internId), eq(workdays.date, today), isNull(workdays.schedule)));
}

/**
 * Guarda los días en que se esperaba al pasante, hasta ayer, con el horario que regía.
 * Así un horario nuevo no cambia el pasado. Feriados y fechas de la pasantía no se miran
 * aquí sino al mostrar, porque pueden corregirse después.
 */
export async function syncWorkdays(tx: Tx, internId: string, now: Date): Promise<void> {
  const [intern] = await tx
    .select({ syncedThrough: interns.syncedThrough, toleranceMinutes: interns.toleranceMinutes })
    .from(interns)
    .where(eq(interns.userId, internId))
    .for("no key update");
  if (!intern) return;
  const [owner] = await tx
    .select({ active: user.active, createdAt: user.createdAt }).from(user).where(eq(user.id, internId));
  if (!owner.active) return;

  const yesterday = addDays(laPazDate(now), -1);
  const first = intern.syncedThrough
    ? addDays(intern.syncedThrough, 1) : laPazDate(owner.createdAt);
  if (first > yesterday) return;

  const byWeekday = await weekOf(tx, internId);
  const rows: (typeof workdays.$inferInsert)[] = [];
  for (let date = first; date <= yesterday; date = addDays(date, 1)) {
    const expected = byWeekday.get(weekdayOf(date));
    if (expected)
      rows.push({
        internId, date,
        schedule: { toleranceMinutes: intern.toleranceMinutes, blocks: expected },
      });
  }
  if (rows.length)
    await tx
      .insert(workdays)
      .values(rows)
      .onConflictDoUpdate({
        target: [workdays.internId, workdays.date],
        set: { schedule: sql`coalesce(${workdays.schedule}, excluded.schedule)` },
      });
  await tx.update(interns).set({ syncedThrough: yesterday }).where(eq(interns.userId, internId));
}

/** Lo mismo, para antes de leer. Casi siempre está al día y no bloquea nada. */
export async function ensureWorkdays(internId: string, now: Date): Promise<void> {
  const [intern] = await db
    .select({ syncedThrough: interns.syncedThrough }).from(interns).where(eq(interns.userId, internId));
  if (!intern || (intern.syncedThrough && intern.syncedThrough >= addDays(laPazDate(now), -1))) return;
  await db.transaction((tx) => syncWorkdays(tx, internId, now));
}

/** Lo mismo para varios pasantes, con una sola consulta para saber a quién le faltan días. */
export async function ensureAll(internIds: string[], now: Date): Promise<void> {
  if (!internIds.length) return;
  const yesterday = addDays(laPazDate(now), -1);
  const behind = await db
    .select({ id: interns.userId })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .where(and(
      inArray(interns.userId, internIds), user.active,
      or(isNull(interns.syncedThrough), lt(interns.syncedThrough, yesterday)),
    ));
  for (const { id } of behind) await db.transaction((tx) => syncWorkdays(tx, id, now));
}
