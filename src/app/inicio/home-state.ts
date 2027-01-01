import type { LocationResult } from "@/lib/location";
import { laPazTime } from "@/lib/time";
import { toSegments, type MarkKind } from "@/lib/workday";
import { getToday } from "@/server/attendance";
import { getOffice } from "@/server/office";

/** Una marca lista para mostrar. */
export type ShownMark = {
  kind: MarkKind;
  time: string;
  location: LocationResult | null;
  officeNetwork: boolean | null;
};

export const showMark = ({ at, ...mark }: {
  kind: MarkKind; at: Date; location: LocationResult | null; officeNetwork: boolean | null;
}): ShownMark => ({ ...mark, time: laPazTime(at) });

/** Lo que necesita la pantalla del pasante, en valores que viajan como JSON. */
export type HomeState = {
  /** Hora del servidor en milisegundos. */
  now: number;
  next: MarkKind;
  marks: ShownMark[];
  minutes: number;
  description: string | null;
  asksLocation: boolean;
};

export async function loadHome(internId: string): Promise<HomeState | null> {
  const [today, office] = await Promise.all([getToday(internId), getOffice()]);
  if (!today) return null;
  return {
    now: Date.now(),
    next: today.next,
    marks: today.marks.map(showMark),
    minutes: toSegments(today.marks).reduce((sum, { minutes }) => sum + (minutes ?? 0), 0),
    description: today.description,
    asksLocation: office !== null,
  };
}
