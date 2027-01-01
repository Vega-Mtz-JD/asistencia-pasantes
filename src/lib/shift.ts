import { minutesOf } from "./workday";

/** La planilla cuenta medios días de 4 horas, no horas exactas. */
const HALF_DAY_HOURS = 4;
const HALF_DAY_MINUTES = HALF_DAY_HOURS * 60;

/** Cuántos medios días puede sumar un día. */
export const SHIFT_LABELS = { 1: "Medio día", 2: "Día completo", 3: "Día y medio" } as const;
export type Halves = keyof typeof SHIFT_LABELS;
export const HALVES: Halves[] = [1, 2, 3];

/** "medio día", dentro de una frase. */
export const describeHalves = (halves: Halves) => SHIFT_LABELS[halves].toLowerCase();

const clamp = (halves: number) => Math.min(3, Math.max(1, halves)) as Halves;
const round = (minutes: number) => Math.round(minutes / HALF_DAY_MINUTES);

/** Medios días que pide un horario: 0 si ese día no se lo esperaba. */
export const scheduledHalves = (blocks: { startTime: string; endTime: string }[]): 0 | Halves =>
  blocks.length === 0 ? 0
    : clamp(round(blocks.reduce((sum, { startTime, endTime }) => sum + minutesOf(endTime) - minutesOf(startTime), 0)));

/** Lo trabajado, al medio día más cercano. Lo confirma un supervisor. */
export const suggestHalves = (minutes: number): Halves => clamp(round(minutes));

/** Si lo trabajado coincide con su horario, y no hace falta preguntar. */
export const isUsual = (minutes: number, blocks: { startTime: string; endTime: string }[]): boolean =>
  blocks.length > 0 && Math.min(3, round(minutes)) === scheduledHalves(blocks);

/** Un día y medio cuenta como un día completo y un medio día. */
export type Shifts = { halfDays: number; fullDays: number };

export const hoursOf = (halves: number): number => halves * HALF_DAY_HOURS;
export const sheetHours = ({ halfDays, fullDays }: Shifts): number => hoursOf(halfDays + 2 * fullDays);

export function describeShifts({ halfDays, fullDays }: Shifts): string {
  return [
    halfDays > 0 && (halfDays === 1 ? "1 medio día" : `${halfDays} medios días`),
    fullDays > 0 && (fullDays === 1 ? "1 día completo" : `${fullDays} días completos`),
  ].filter(Boolean).join(" y ") || "0 días";
}
