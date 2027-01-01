/** Estado de la revisión de un día. Lo que dicen las marcas es DayStatus, en workday.ts. */
export const REVIEW_STATUSES = ["pending", "observed", "answered", "accepted", "absent", "justified"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REVIEW_LABELS: Record<ReviewStatus, string> = {
  pending: "Por revisar",
  observed: "Observado",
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
