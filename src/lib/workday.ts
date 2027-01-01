import type { ScheduleBlock } from "./schedule";
import { laPazTime } from "./time";

export const MARK_KINDS = ["in", "out"] as const;
export type MarkKind = (typeof MARK_KINDS)[number];
export type Mark = { kind: MarkKind; at: Date };

/** De una llegada a su salida. `end` es null si la salida no se marcó. */
export type Segment = { start: string; end: string | null; minutes: number | null };

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

/** Une cada llegada con su salida. Recibe las marcas de un día, en orden. */
export function toSegments(marks: Mark[]): Segment[] {
  const segments: Segment[] = [];
  for (const { kind, at } of marks) {
    const time = laPazTime(at);
    if (kind === "in") {
      segments.push({ start: time, end: null, minutes: null });
      continue;
    }
    const open = segments.at(-1);
    if (!open || open.end) continue;
    open.end = time;
    // Con las horas que se ven, para que la cuenta se pueda comprobar a mano.
    open.minutes = minutesOf(time) - minutesOf(open.start);
  }
  return segments;
}

export function formatDuration(minutes: number): string {
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return [hours && `${hours} h`, (rest || !hours) && `${rest} min`].filter(Boolean).join(" ");
}

export type DayStatus = "complete" | "working" | "missing-exit" | "no-record" | "holiday";
export type Day = {
  date: string;
  status: DayStatus;
  segments: Segment[];
  minutes: number;
  holiday: string | null;
};

/** Fechas de un mes AAAA-MM. En UTC, porque una fecha sola no tiene zona horaria. */
function datesOf(month: string): { date: string; weekday: number }[] {
  const [year, number] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return Array.from({ length }, (_, i) => {
    const day = new Date(Date.UTC(year, number - 1, i + 1));
    return { date: day.toISOString().slice(0, 10), weekday: day.getUTCDay() || 7 };
  });
}

/** Días para mostrar de un mes, del más reciente al más antiguo. */
export function monthDays(input: {
  month: string;
  today: string;
  /** Desde y hasta cuándo se espera asistencia. */
  from: string;
  to: string | null;
  schedule: ScheduleBlock[];
  holidays: Map<string, string>;
  marks: Map<string, Mark[]>;
}): Day[] {
  const { today, from, to } = input;
  const workdays = new Set(input.schedule.map((block) => block.weekday));
  const days: Day[] = [];
  for (const { date, weekday } of datesOf(input.month)) {
    const segments = toSegments(input.marks.get(date) ?? []);
    const holiday = input.holidays.get(date) ?? null;
    const minutes = segments.reduce((sum, segment) => sum + (segment.minutes ?? 0), 0);
    let status: DayStatus;
    if (segments.length) {
      const open = segments.at(-1)!.end === null;
      status = !open ? "complete" : date === today ? "working" : "missing-exit";
    } else {
      if (date >= today || date < from || (to && date > to)) continue;
      if (holiday) status = "holiday";
      else if (workdays.has(weekday)) status = "no-record";
      else continue;
    }
    days.push({ date, status, segments, minutes, holiday });
  }
  return days.reverse();
}
