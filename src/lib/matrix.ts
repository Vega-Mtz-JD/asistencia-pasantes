import type { CalendarState } from "./calendar";
import { addDays, weekdayOf } from "./time";
import { minutesOf, type Segment } from "./workday";

type Row = { month: { date: string; state: CalendarState | null }[]; segments: Segment[] };
export type MatrixDay = { date: string; thisWeek: boolean; /** Si va separado del anterior. */ startsWeek: boolean };

/** Las columnas del mes: de lunes a viernes, y el fin de semana solo si alguien tuvo algo ese día. */
export function matrixDays(people: Row[], today: string): MatrixDay[] {
  if (!people.length) return [];
  const used = new Set(people.flatMap(({ month, segments }) => [
    ...month.filter(({ state }) => state && state !== "holiday").map(({ date }) => date),
    ...(segments.length ? [today] : []),
  ]));
  const monday = addDays(today, 1 - weekdayOf(today));
  const sunday = addDays(monday, 6);
  return people[0].month
    .filter(({ date }) => weekdayOf(date) < 6 || used.has(date))
    .map(({ date }, i, shown) => ({
      date, thisWeek: date >= monday && date <= sunday,
      startsWeek: i > 0 && weekdayOf(date) < weekdayOf(shown[i - 1].date),
    }));
}

/** Entre qué horas va la línea de hoy: de 08 a 18, o más si alguien marcó fuera. */
export function timelineHours(segments: Segment[], now: string): [number, number] {
  const starts = segments.map(({ start }) => minutesOf(start));
  const ends = segments.map(({ end }) => minutesOf(end ?? now));
  return [Math.floor(Math.min(8 * 60, ...starts) / 60), Math.ceil(Math.max(18 * 60, ...ends) / 60)];
}
