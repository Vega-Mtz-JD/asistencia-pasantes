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
