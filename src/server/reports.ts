import { and, asc, eq, gte, inArray, lt, lte, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { areas, holidays, interns, marks, user, workdays } from "@/db/schema";
import { totalsOf, type ReportDay, type Totals } from "@/lib/report";
import { laPazDate } from "@/lib/time";
import { toSegments } from "@/lib/workday";
import { isValid } from "./attendance";
import { loadDays, type ReviewDay } from "./review";
import { visibleTo } from "./scope";
import { ensureAll, isVisible } from "./workdays";

export type Range = { from: string; to: string };
export type ReportRow = {
  internId: string;
  name: string;
  areaName: string;
  active: boolean;
  /** Último día antes del primero sin cerrar, en toda su pasantía. */
  reviewedThrough: string | null;
  totals: Totals;
  days: ReportDay[];
};

/** Un día que ningún supervisor cerró todavía. */
export const isOpen = sql`${workdays.status} in ('pending', 'observed', 'answered')`;

/** Los filtros que puede usar esa persona: solo lo que le toca ver. */
export async function getFilters(viewerId: string): Promise<{
  areas: { id: string; name: string }[];
  interns: { id: string; name: string; areaId: string; active: boolean }[];
}> {
  const people = await db
    .select({ id: user.id, name: user.name, areaId: areas.id, areaName: areas.name, active: user.active })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .innerJoin(areas, eq(areas.id, interns.areaId))
    .where(visibleTo(viewerId))
    .orderBy(asc(user.name), asc(user.id));
  const names = new Map(people.map((person) => [person.areaId, person.areaName]));
  return {
    areas: [...names].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "es")),
    interns: people.map(({ id, name, areaId, active }) => ({ id, name, areaId, active })),
  };
}

async function load(who: SQL | undefined, { from, to }: Range, now: Date): Promise<ReportRow[]> {
  const people = await db
    .select({ internId: interns.userId, name: user.name, areaName: areas.name, active: user.active })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .innerJoin(areas, eq(areas.id, interns.areaId))
    .where(who)
    .orderBy(asc(user.name), asc(user.id));
  if (!people.length) return [];
  const ids = people.map((person) => person.internId);
  await ensureAll(ids, now);

  const past = and(inArray(workdays.internId, ids), lt(workdays.date, laPazDate(now)));
  const inRange = and(past, gte(workdays.date, from), lte(workdays.date, to));
  const [rows, reviewed] = await Promise.all([readDays(inRange), reviewedThroughOf(past)]);
  const daysOf = Map.groupBy(rows, (row) => row.internId);

  return people.map((person) => {
    const days = (daysOf.get(person.internId) ?? []).map(({ date, status, holiday, segments, schedule, halfDays }): ReportDay =>
      ({ date, status, holiday, segments, schedule, halfDays }));
    return { ...person, reviewedThrough: reviewed.get(person.internId) ?? null, totals: totalsOf(days), days };
  });
}

/** Días que se muestran, en orden, con lo que necesitan las cuentas. */
export async function readDays(
  where: SQL | undefined,
): Promise<(ReportDay & { id: string; internId: string })[]> {
  const [rows, allMarks] = await Promise.all([
    db
      .select({
        id: workdays.id, internId: workdays.internId, date: workdays.date, status: workdays.status,
        schedule: workdays.schedule, holiday: holidays.name, halfDays: workdays.halfDays,
        inside: sql<boolean>`${workdays.date} >= ${interns.startDate}
          and (${interns.endDate} is null or ${workdays.date} <= ${interns.endDate})`,
      })
      .from(workdays)
      .innerJoin(interns, eq(interns.userId, workdays.internId))
      .leftJoin(holidays, eq(holidays.date, workdays.date))
      .where(and(where, isVisible))
      .orderBy(asc(workdays.date)),
    db
      .select({ workdayId: marks.workdayId, kind: marks.kind, at: marks.markedAt })
      .from(marks)
      .innerJoin(workdays, eq(workdays.id, marks.workdayId))
      .where(and(where, isValid))
      .orderBy(asc(marks.markedAt)),
  ]);
  const marksOfDay = Map.groupBy(allMarks, (mark) => mark.workdayId);
  return rows.map(({ inside, schedule, ...day }) => ({
    ...day,
    segments: toSegments(marksOfDay.get(day.id) ?? []),
    schedule: inside && !day.holiday ? schedule : null,
  }));
}

async function reviewedThroughOf(past: SQL | undefined): Promise<Map<string, string | null>> {
  const days = db
    .select({
      internId: workdays.internId, date: workdays.date,
      firstOpen: sql<string | null>`min(${workdays.date}) filter (where ${isOpen}) over (partition by ${workdays.internId})`
        .as("first_open"),
    })
    .from(workdays)
    .innerJoin(interns, eq(interns.userId, workdays.internId))
    .where(and(past, isVisible))
    .as("days");
  const rows = await db
    .select({ internId: days.internId, last: sql<string>`max(${days.date})::text` })
    .from(days)
    .where(sql`${days.firstOpen} is null or ${days.date} < ${days.firstOpen}`)
    .groupBy(days.internId);
  return new Map(rows.map((row) => [row.internId, row.last]));
}

/** El informe de quienes esa persona puede ver. Quien ya se fue aparece solo si tiene días. */
export async function getReport(
  viewerId: string,
  filter: Range & { areaId?: string; internId?: string },
  now = new Date(),
): Promise<ReportRow[]> {
  const rows = await load(and(
    visibleTo(viewerId),
    filter.areaId ? eq(interns.areaId, filter.areaId) : undefined,
    filter.internId ? eq(interns.userId, filter.internId) : undefined,
  ), filter, now);
  return rows.filter((row) => row.active || row.days.length > 0);
}

/** Un pasante con el detalle de sus días, o null si esa persona no puede verlo. */
export async function getInternDays(
  viewerId: string,
  internId: string,
  range: Range,
  now = new Date(),
): Promise<{ row: ReportRow; days: ReviewDay[] } | null> {
  const [row] = await load(and(visibleTo(viewerId), eq(interns.userId, internId)), range, now);
  if (!row) return null;
  const days = await loadDays(db, and(
    eq(workdays.internId, internId), lt(workdays.date, laPazDate(now)),
    gte(workdays.date, range.from), lte(workdays.date, range.to), isVisible,
  ));
  return { row, days };
}
