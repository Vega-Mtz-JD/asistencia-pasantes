/** Estado de la revisión de un día. Lo que dicen las marcas es DayStatus, en workday.ts. */
export const REVIEW_STATUSES = ["pending", "observed", "answered", "accepted", "absent", "justified"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REVIEW_LABELS: Record<ReviewStatus, string> = {
  pending: "Por revisar",
  observed: "Por corregir",
  answered: "Respondido",
  accepted: "Aceptado",
  absent: "No vino",
  justified: "Justificado",
};

export const isClosed = (status: ReviewStatus) =>
  status === "accepted" || status === "absent" || status === "justified";

/** Un día cerrado sin asistencia no suma horas, aunque tenga marcas. */
export const countsHours = (status: ReviewStatus) => status !== "absent" && status !== "justified";

/** Horario que regía un día, guardado con él. */
export type DaySchedule = {
  toleranceMinutes: number;
  blocks: { startTime: string; endTime: string }[];
};

export const DECISIONS = ["accept", "observe", "absent", "justify", "reopen"] as const;
export type Decision = (typeof DECISIONS)[number];

/** Cómo queda un día después de cada decisión. */
export const DECISION_RESULT: Record<Decision, ReviewStatus> = {
  accept: "accepted",
  observe: "observed",
  absent: "absent",
  justify: "justified",
  reopen: "pending",
};

export const REASONS = ["late", "absent", "left-early", "other"] as const;
export type Reason = (typeof REASONS)[number];

export const REASON_LABELS: Record<Reason, string> = {
  late: "Llegó tarde",
  absent: "No vino",
  "left-early": "Se fue antes",
  other: "Otro",
};

export function allowedDecisions(
  status: ReviewStatus,
  { hasMarks, asks = false }: { hasMarks: boolean; /** El pasante envió horas que esperan respuesta. */ asks?: boolean },
): Decision[] {
  if (isClosed(status)) return ["reopen"];
  if (asks) return ["accept", "observe"];
  if (status === "answered")
    return hasMarks ? ["accept", "observe", "absent", "justify"] : ["absent", "justify", "observe"];
  if (status === "pending") return hasMarks ? ["accept", "observe"] : ["absent", "justify", "observe"];
  return hasMarks ? ["accept", "absent", "justify"] : ["absent", "justify"];
}

/** Último día antes del primero sin cerrar, o null. Recibe los días en orden. */
export function reviewedThrough(days: { date: string; status: ReviewStatus }[]): string | null {
  const open = days.findIndex((day) => !isClosed(day.status));
  return (open === -1 ? days.at(-1) : days[open - 1])?.date ?? null;
}

export const CORRECTION_STATUSES = ["pending", "accepted", "rejected", "withdrawn"] as const;
export type CorrectionStatus = (typeof CORRECTION_STATUSES)[number];

/** Envió cómo debió quedar el día y nadie lo resolvió. */
export const awaitsCorrection = (day: { correction: { status: CorrectionStatus } | null }) =>
  day.correction?.status === "pending";

/** Si "Aceptar todo" cierra este día: marcado ese mismo día, completo y como dice su horario. */
export const canAcceptAll = (day: {
  status: ReviewStatus;
  complete: boolean;
  usual: boolean;
  filledLater: boolean;
  correction: { status: CorrectionStatus } | null;
}) => day.status === "pending" && !day.filledLater && day.complete && day.usual && !awaitsCorrection(day);

export const DECISION_LABELS: Record<Decision, string> = {
  accept: "Aceptar",
  observe: "Pedir corrección",
  absent: "No vino",
  justify: "Justificado",
  reopen: "Reabrir",
};
