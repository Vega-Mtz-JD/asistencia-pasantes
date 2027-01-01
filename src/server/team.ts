import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { areas, interns, schedules, user, workdays } from "@/db/schema";
import type { CalendarDay, CalendarState } from "@/lib/calendar";
import { datesOf } from "@/lib/month";
import { hoursOf } from "@/lib/shift";
import { addDays, laPazDate, weekdayOf } from "@/lib/time";
import { loadCalendars } from "./calendar";
import { isOpen } from "./reports";
import { visibleTo } from "./scope";
import { getTodayPanel, type TodayState } from "./today";
import { isVisible } from "./workdays";

export type TeamPerson = {
  internId: string;
  name: string;
  areaName: string;
  today: TodayState;
  /** HH:MM de su llegada o salida de hoy. */
  at: string | null;
  week: { date: string; state: CalendarState | null }[];
  /** Horas de planilla del mes actual. */
  acceptedHours: number;
  /** Días pasados que nadie cerró todavía. */
  toReview: number;
};
export type Team = {
  people: TeamPerson[];
  /** Los días de esta semana, hasta hoy, en que se esperaba a alguien. */
  attendance: { date: string; present: number; expected: number }[];
  areas: { name: string; acceptedHours: number }[];
};

/** Cómo va el equipo que esa persona puede ver: hoy, esta semana y este mes. */
export async function getTeam(viewerId: string, now = new Date()): Promise<Team> {
  const people = await getTodayPanel(viewerId, now);
  if (!people.length) return { people: [], attendance: [], areas: [] };
  const ids = people.map((person) => person.internId);
  const today = laPazDate(now);
  const monday = addDays(today, 1 - weekdayOf(today));
  const sunday = addDays(monday, 6);
  const first = `${today.slice(0, 7)}-01`;

  // Primero los calendarios: guardan los días que falten, y el resto los cuenta.
  const calendars = await loadCalendars(ids, { from: first < monday ? first : monday, to: sunday }, now);
  const [open, weekends] = await Promise.all([
    db
      .select({ internId: workdays.internId, count: sql<number>`count(*)::int` })
      .from(workdays)
      .innerJoin(interns, eq(interns.userId, workdays.internId))
      .where(and(inArray(workdays.internId, ids), lt(workdays.date, today), isOpen, isVisible))
      .groupBy(workdays.internId),
    db.selectDistinct({ weekday: schedules.weekday }).from(schedules)
      .where(and(inArray(schedules.internId, ids), gte(schedules.weekday, 6))),
  ]);
  const openOf = new Map(open.map(({ internId, count }) => [internId, count]));

  const stateOf = new Map(people.map((person) => [person.internId, person.state]));
  const all = [...calendars].flatMap(([internId, days]) =>
    days.filter(({ date }) => date >= monday).map((day) => ({ internId, ...day })));
  const attendance = Map.groupBy(all.filter(({ date }) => date <= today), ({ date }) => date);
  const used = new Set([
    ...[1, 2, 3, 4, 5].map((weekday) => addDays(monday, weekday - 1)),
    ...weekends.map(({ weekday }) => addDays(monday, weekday - 1)),
    ...all.filter((day) => day.segments.length || (day.state && day.state !== "holiday")).map(({ date }) => date),
  ]);

  const rows = people.map(({ state, ...person }): TeamPerson => {
    const days = calendars.get(person.internId)!;
    return {
      ...person, today: state,
      week: days.filter(({ date }) => used.has(date)).map(({ date, state }) => ({ date, state })),
      acceptedHours: days.reduce((sum, day) => sum + (day.date >= first && day.date <= today ? hoursOf(day.halfDays ?? 0) : 0), 0),
      toReview: openOf.get(person.internId) ?? 0,
    };
  });

  return {
    people: rows,
    attendance: [...attendance].sort(([a], [b]) => a.localeCompare(b)).map(([date, days]) => {
      const came = days.filter((day) => day.segments.length > 0 && day.state !== "closed");
      const awaited = days.filter((day) => day.segments.length > 0 || (date === today
        ? stateOf.get(day.internId) !== "off" : day.state !== null && day.state !== "holiday"));
      return { date, present: came.length, expected: awaited.length };
    }).filter((day) => day.expected > 0),
    areas: [...Map.groupBy(rows, (row) => row.areaName)]
      .map(([name, members]) => ({ name, acceptedHours: members.reduce((sum, row) => sum + row.acceptedHours, 0) }))
      .sort((a, b) => a.name.localeCompare(b.name, "es")),
  };
}

/** El mes AAAA-MM de un pasante, o null si esa persona no puede verlo. Nunca incluye sus notas. */
export async function getTeamCalendar(
  viewerId: string,
  internId: string,
  month: string,
  now = new Date(),
): Promise<{ name: string; areaName: string; days: CalendarDay[] } | null> {
  const [intern] = await db
    .select({ name: user.name, areaName: areas.name })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .innerJoin(areas, eq(areas.id, interns.areaId))
    .where(and(visibleTo(viewerId), eq(interns.userId, internId)));
  if (!intern) return null;
  const dates = datesOf(month);
  const days = await loadCalendars([internId], { from: dates[0], to: dates.at(-1)! }, now);
  return { ...intern, days: days.get(internId)! };
}
