import type { CalendarDay, CalendarState } from "./calendar";
import { hoursOf } from "./shift";
import { weekdayOf } from "./time";

/** Lo que falta hacer primero en una semana. */
export type WeekState = "fix" | "empty" | "review" | "done" | "none";
export const WEEK_LABELS: Record<WeekState, string> = {
  fix: "Por corregir", empty: "Sin llenar", review: "En revisión", done: "Completa", none: "Sin días",
};

export type Week = {
  from: string;
  to: string;
  acceptedHours: number;
  reviewHours: number;
  state: WeekState;
  days: CalendarDay[];
};
export type DayCounts = Record<Exclude<CalendarState, "holiday">, number>;
export type Progress = { acceptedHours: number; reviewHours: number; counts: DayCounts; weeks: Week[] };

/** Horas de planilla: las aceptadas y las que sumaría lo que espera revisión. */
const hoursIn = (days: CalendarDay[]) => ({
  acceptedHours: days.reduce((sum, day) => sum + hoursOf(day.halfDays ?? 0), 0),
  reviewHours: days.reduce((sum, day) => sum + (day.state === "review" ? hoursOf(day.suggested ?? 0) : 0), 0),
});

function weekState(days: CalendarDay[]): WeekState {
  for (const state of ["fix", "empty", "review"] as const)
    if (days.some((day) => day.state === state)) return state;
  return days.some((day) => day.state === "accepted" || day.state === "closed") ? "done" : "none";
}

/** Cómo van unos días seguidos, en total y por semana de lunes a domingo. */
export function progressOf(days: CalendarDay[]): Progress {
  const counts: DayCounts = { accepted: 0, review: 0, fix: 0, empty: 0, closed: 0 };
  const groups: CalendarDay[][] = [];
  for (const day of days) {
    if (day.state && day.state !== "holiday") counts[day.state] += 1;
    if (!groups.length || weekdayOf(day.date) === 1) groups.push([]);
    groups.at(-1)!.push(day);
  }
  return {
    ...hoursIn(days), counts,
    weeks: groups.map((week) => ({
      from: week[0].date, to: week.at(-1)!.date, ...hoursIn(week), state: weekState(week), days: week,
    })),
  };
}
