import { countsHours, isClosed, type DaySchedule, type ReviewStatus } from "./day";
import { formatDuration, minutesOf, type Segment } from "./workday";

/** Un día para las cuentas del informe. */
export type ReportDay = {
  date: string;
  status: ReviewStatus;
  segments: Segment[];
  holiday: string | null;
  /** Nulo si ese día no se lo esperaba: feriado, fuera de su horario o de la pasantía. */
  schedule: DaySchedule | null;
};

/** "Sin registro" no es una falta: eso lo decide un supervisor. */
export type Kind = "attended" | "absent" | "justified" | "unrecorded" | "unexpected";

export const KIND_NAMES: Record<Kind, string> = {
  attended: "Asistió",
  absent: "No vino",
  justified: "Justificado",
  unrecorded: "Sin registro",
  unexpected: "Día no esperado",
};

export type Figures = {
  kind: Kind;
  minutes: number;
  /** Lo que pedía su horario. Un día justificado no debe horas. */
  expectedMinutes: number;
  /** Desde la hora de entrada. 0 si llegó dentro de la tolerancia. */
  lateMinutes: number;
  missingExit: boolean;
};

export function dayFigures({ status, segments, schedule }: ReportDay): Figures {
  const expectedMinutes = status === "justified" ? 0 : (schedule?.blocks ?? [])
    .reduce((sum, { startTime, endTime }) => sum + minutesOf(endTime) - minutesOf(startTime), 0);
  const counts = countsHours(status) && segments.length > 0;
  if (!counts) {
    const kind = status === "absent" || status === "justified" ? status
      : schedule ? "unrecorded" : "unexpected";
    return { kind, minutes: 0, expectedMinutes, lateMinutes: 0, missingExit: false };
  }
  const delay = schedule?.blocks.length
    ? minutesOf(segments[0].start) - minutesOf(schedule.blocks[0].startTime) : 0;
  return {
    kind: "attended",
    minutes: segments.reduce((sum, segment) => sum + (segment.minutes ?? 0), 0),
    expectedMinutes,
    lateMinutes: schedule && delay > schedule.toleranceMinutes ? delay : 0,
    missingExit: segments.at(-1)!.end === null,
  };
}

export type Totals = {
  attended: number;
  absent: number;
  justified: number;
  unrecorded: number;
  lateDays: number;
  lateMinutes: number;
  acceptedMinutes: number;
  /** Horas de días sin cerrar. */
  openMinutes: number;
  /** Hechas menos esperadas, solo en días aceptados o cerrados como "no vino". */
  differenceMinutes: number;
  openDays: number;
};

export function totalsOf(days: ReportDay[]): Totals {
  const totals: Totals = {
    attended: 0, absent: 0, justified: 0, unrecorded: 0, lateDays: 0, lateMinutes: 0,
    acceptedMinutes: 0, openMinutes: 0, differenceMinutes: 0, openDays: 0,
  };
  for (const day of days) {
    const { kind, minutes, expectedMinutes, lateMinutes } = dayFigures(day);
    if (kind !== "unexpected") totals[kind] += 1;
    totals.lateMinutes += lateMinutes;
    if (lateMinutes) totals.lateDays += 1;
    if (isClosed(day.status)) {
      totals.acceptedMinutes += minutes;
      totals.differenceMinutes += minutes - expectedMinutes;
    } else {
      totals.openMinutes += minutes;
      totals.openDays += 1;
    }
  }
  return totals;
}

/** "+2 h 15 min" o "−4 h 17 min". */
export const formatDifference = (minutes: number): string =>
  `${minutes > 0 ? "+" : minutes < 0 ? "−" : ""}${formatDuration(Math.abs(minutes))}`;

/** Las columnas del informe, en orden. Las usan la pantalla, el PDF y el Excel. */
export const COLUMNS: { label: string; value: (totals: Totals) => string }[] = [
  { label: KIND_NAMES.attended, value: (t) => String(t.attended) },
  { label: KIND_NAMES.absent, value: (t) => String(t.absent) },
  { label: KIND_NAMES.justified, value: (t) => String(t.justified) },
  { label: KIND_NAMES.unrecorded, value: (t) => String(t.unrecorded) },
  { label: "Atrasos", value: (t) => (t.lateDays ? `${t.lateDays} (${formatDuration(t.lateMinutes)})` : "0") },
  { label: "Horas aceptadas", value: (t) => formatDuration(t.acceptedMinutes) },
  { label: "Horas por revisar", value: (t) => formatDuration(t.openMinutes) },
  { label: "Horas totales", value: (t) => formatDuration(t.acceptedMinutes + t.openMinutes) },
  { label: "Diferencia", value: (t) => formatDifference(t.differenceMinutes) },
];
