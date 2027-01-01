import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { holidays, interns, schedules, user, workdays } from "@/db/schema";
import { calendarState, type CalendarDay } from "@/lib/calendar";
import { awaitsCorrection, REASON_LABELS } from "@/lib/day";
import { datesOf } from "@/lib/month";
import { hoursOf } from "@/lib/shift";
import { addDays, laPazDate, weekdayOf } from "@/lib/time";
import type { Range } from "./reports";
import { loadDays } from "./review";
import { ensureAll, sinceOf } from "./workdays";

/**
 * Los días de varios pasantes entre dos fechas, todos y en orden.
 * Con `own`, los anteriores a que el sistema lo conociera cuentan como sin llenar, según su
 * horario actual. Solo los ve el pasante: a su supervisor le llegan cuando los envía.
 */
export async function loadCalendars(
  internIds: string[],
  { from, to }: Range,
  now: Date,
  { own = false }: { own?: boolean } = {},
): Promise<Map<string, CalendarDay[]>> {
  if (!internIds.length) return new Map();
  await ensureAll(internIds, now);
  const today = laPazDate(now);
  const [people, blocks, free, saved] = await Promise.all([
    db
      .select({
        id: interns.userId, start: interns.startDate, end: interns.endDate,
        trackedFrom: interns.trackedFrom, createdAt: user.createdAt,
      })
      .from(interns)
      .innerJoin(user, eq(user.id, interns.userId))
      .where(inArray(interns.userId, internIds)),
    own
      ? db.select({ internId: schedules.internId, weekday: schedules.weekday }).from(schedules)
        .where(inArray(schedules.internId, internIds))
      : [],
    db.select().from(holidays).where(and(gte(holidays.date, from), lte(holidays.date, to))),
    loadDays(db, and(inArray(workdays.internId, internIds), gte(workdays.date, from), lte(workdays.date, to))),
  ]);
  const holidayOf = new Map(free.map(({ date, name }) => [date, name]));
  const dayOf = new Map(saved.map((day) => [`${day.internId} ${day.date}`, day]));
  const weekdays = new Set(blocks.map(({ internId, weekday }) => `${internId} ${weekday}`));

  return new Map(people.map(({ id, start, end, trackedFrom, createdAt }) => {
    const known = trackedFrom ?? laPazDate(createdAt);
    const days: CalendarDay[] = [];
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const day = dayOf.get(`${id} ${date}`);
      const inside = date >= start && (!end || date <= end);
      const expected = inside
        && (!!day?.schedule.length || (own && date < known && weekdays.has(`${id} ${weekdayOf(date)}`)));
      const holiday = holidayOf.get(date) ?? null;
      const last = day?.status === "observed" ? day.lastReview : null;
      days.push({
        date, holiday,
        state: calendarState({
          date, today, expected, status: day?.status ?? "pending", hasMarks: !!day?.marks.length,
          missingExit: !!day?.marks.length && !day.complete, holiday: holiday !== null,
          pendingCorrection: !!day && awaitsCorrection(day),
        }),
        status: day?.status ?? "pending",
        segments: day?.segments ?? [],
        description: day?.description ?? null,
        halfDays: day?.halfDays ?? null,
        suggested: day?.suggested ?? null,
        filledLater: day?.filledLater ?? false,
        corrected: day?.corrected ?? false,
        comment: last ? last.comment ?? (last.reason && REASON_LABELS[last.reason]) : null,
      });
    }
    return [id, days];
  }));
}

/** El mes AAAA-MM de un pasante, para él mismo. Nulo si faltan sus datos. */
export async function getCalendar(
  internId: string,
  month: string,
  now = new Date(),
): Promise<{
  /** Desde cuándo puede completar días. */
  since: string;
  days: CalendarDay[];
  /** Lo aceptado en toda su pasantía. */
  total: { hours: number; days: number };
} | null> {
  const [owner] = await db
    .select({ start: interns.startDate, createdAt: user.createdAt })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .where(eq(interns.userId, internId));
  if (!owner) return null;
  const since = sinceOf(owner.start, owner.createdAt);
  const today = laPazDate(now);
  const dates = datesOf(month);
  const [first, last] = [dates[0], dates.at(-1)!];
  const all = (await loadCalendars(
    [internId], { from: first < since ? first : since, to: last > today ? last : today }, now, { own: true },
  )).get(internId)!;
  const accepted = all.filter((day) => day.halfDays);
  return {
    since,
    days: all.filter((day) => day.date >= first && day.date <= last),
    total: { hours: hoursOf(accepted.reduce((sum, day) => sum + day.halfDays!, 0)), days: accepted.length },
  };
}

/** Un mes AAAA-MM con solo sus feriados, para quien no tiene asistencia propia. */
export async function getHolidayCalendar(month: string): Promise<CalendarDay[]> {
  const dates = datesOf(month);
  const free = await db
    .select().from(holidays).where(and(gte(holidays.date, dates[0]), lte(holidays.date, dates.at(-1)!)));
  const nameOf = new Map(free.map(({ date, name }) => [date, name]));
  return dates.map((date) => ({
    date, holiday: nameOf.get(date) ?? null, state: nameOf.has(date) ? "holiday" : null, status: "pending", segments: [],
    description: null, halfDays: null, suggested: null, filledLater: false, corrected: false, comment: null,
  }));
}
