import type { ReviewStatus } from "./day";
import type { Halves } from "./shift";
import type { Segment } from "./workday";

/** El color de un día en el calendario. */
export const CALENDAR_STATES = ["accepted", "review", "fix", "empty", "holiday", "closed"] as const;
export type CalendarState = (typeof CALENDAR_STATES)[number];

export const CALENDAR_LABELS: Record<CalendarState, string> = {
  accepted: "Aceptado",
  review: "En revisión",
  fix: "Por corregir",
  empty: "Sin llenar",
  holiday: "Feriado",
  closed: "Sin asistencia",
};

export type CalendarDay = {
  /** AAAA-MM-DD */
  date: string;
  state: CalendarState | null;
  status: ReviewStatus;
  holiday: string | null;
  segments: Segment[];
  description: string | null;
  /** Medios días que suma. Nulo si no está aceptado. */
  halfDays: Halves | null;
  /** Medios días que sumaría si se acepta. */
  suggested: Halves | null;
  /** Todo lo que tiene lo escribió después: ninguna marca se hizo ese día. */
  filledLater: boolean;
  /** Una corrección aceptada cambió sus marcas. */
  corrected: boolean;
  /** Qué le pidió corregir su supervisor y sigue sin respuesta. */
  comment: string | null;
};

/** Gana la primera regla que se cumple. Nulo es un día sin color. */
export function calendarState(day: {
  date: string;
  today: string;
  status: ReviewStatus;
  hasMarks: boolean;
  missingExit: boolean;
  /** Si su horario lo esperaba ese día. */
  expected: boolean;
  holiday: boolean;
  pendingCorrection: boolean;
}): CalendarState | null {
  const free = day.holiday ? "holiday" : null;
  if (day.date > day.today) return free;
  if (day.status === "accepted") return "accepted";
  if (day.status === "absent" || day.status === "justified") return "closed";
  if (day.pendingCorrection) return "review";
  if (day.status === "observed") return "fix";
  if (day.date === day.today) return day.hasMarks ? null : free;
  if (day.status === "answered") return "review";
  if (!day.hasMarks) return free ?? (day.expected ? "empty" : null);
  return day.missingExit ? "fix" : "review";
}
