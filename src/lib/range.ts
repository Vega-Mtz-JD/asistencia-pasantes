import { z } from "zod";
import { addDays } from "./time";

const MAX_DAYS = 366;
const date = z.iso.date().refine((value) => value >= "2000-01-01");

/**
 * Lee las fechas de un informe, que llega hasta ayer. Sin fechas usa el mes de ayer.
 * Si algo no sirve, devuelve ese mismo rango y el motivo.
 */
export function readRange(from: unknown, to: unknown, today: string): { from: string; to: string; error: string | null } {
  const yesterday = addDays(today, -1);
  const fallback = { from: `${yesterday.slice(0, 8)}01`, to: yesterday };
  const fail = (error: string) => ({ ...fallback, error });

  for (const value of [from, to])
    if (value !== undefined && value !== "" && !date.safeParse(value).success) return fail("Revisa las fechas.");

  const asked = (to as string) || yesterday;
  const end = asked > yesterday ? yesterday : asked;
  const start = (from as string) || `${end.slice(0, 8)}01`;
  if (start > asked) return fail("La fecha inicial debe ser anterior a la final.");
  if (start > end) return fail("El informe llega hasta ayer. Elige una fecha anterior.");
  if (addDays(start, MAX_DAYS) <= end) return fail("Elige como máximo un año.");
  return { from: start, to: end, error: null };
}
