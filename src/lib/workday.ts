import { countsHours, type ReviewStatus } from "./day";
import { laPazTime } from "./time";

export const MARK_KINDS = ["in", "out"] as const;
export const KIND_LABELS = { in: "Llegada", out: "Salida" } as const;
export type MarkKind = (typeof MARK_KINDS)[number];
export type Mark = { kind: MarkKind; at: Date };

/** De una llegada a su salida. `end` es null si la salida no se marcó. */
export type Segment = { start: string; end: string | null; minutes: number | null };

/** "08:00 a 12:00", o "08:00 sin salida". */
export const describeSegment = ({ start, end }: Pick<Segment, "start" | "end">): string =>
  end ? `${start} a ${end}` : `${start} sin salida`;

/** Minutos desde medianoche de una hora HH:MM. */
export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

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
  review: ReviewStatus;
};

/** Fechas de un mes AAAA-MM. En UTC, porque una fecha sola no tiene zona horaria. */
function datesOf(month: string): string[] {
  const [year, number] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

/** Días para mostrar de un mes, del más reciente al más antiguo. */
export function monthDays(input: {
  month: string;
  today: string;
  /** Desde y hasta cuándo se espera asistencia. */
  from: string;
  to: string | null;
  /** Días en que su horario lo esperaba. */
  expected: Set<string>;
  reviews: Map<string, ReviewStatus>;
  /** Días en que pidió una corrección: se muestran siempre, para que vea qué pasó con ella. */
  asked: Set<string>;
  holidays: Map<string, string>;
  marks: Map<string, Mark[]>;
}): Day[] {
  const { today, from, to } = input;
  const days: Day[] = [];
  for (const date of datesOf(input.month)) {
    const segments = toSegments(input.marks.get(date) ?? []);
    const holiday = input.holidays.get(date) ?? null;
    const review = input.reviews.get(date) ?? "pending";
    const minutes = countsHours(review)
      ? segments.reduce((sum, segment) => sum + (segment.minutes ?? 0), 0) : 0;
    let status: DayStatus;
    if (segments.length) {
      const open = segments.at(-1)!.end === null;
      status = !open ? "complete" : date === today ? "working" : "missing-exit";
    } else if (review !== "pending" || input.asked.has(date)) {
      status = "no-record";
    } else {
      if (date >= today || date < from || (to && date > to)) continue;
      if (holiday) status = "holiday";
      else if (input.expected.has(date)) status = "no-record";
      else continue;
    }
    days.push({ date, status, segments, minutes, holiday, review });
  }
  return days.reverse();
}
