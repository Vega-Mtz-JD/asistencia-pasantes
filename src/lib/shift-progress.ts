import type { DaySchedule } from "./day";
import { formatDuration, minutesOf } from "./workday";

type Block = DaySchedule["blocks"][number];

/** Cuánto de la jornada de hoy lleva. Solo suma lo hecho: no dice atrasos. Nulo si hoy no tiene horario. */
export function shiftProgress(schedule: Block[], minutes: number): { percent: number; label: string } | null {
  const total = schedule.reduce((sum, { startTime, endTime }) => sum + minutesOf(endTime) - minutesOf(startTime), 0);
  if (total <= 0) return null;
  return {
    percent: Math.min(100, Math.round((minutes / total) * 100)),
    label: `${formatDuration(minutes)} de ${formatDuration(total)}`,
  };
}
