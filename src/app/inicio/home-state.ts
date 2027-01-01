import { laPazDate, laPazTime } from "@/lib/time";
import { toSegments, type MarkKind } from "@/lib/workday";
import { getQuestions, getToday, type MarkView } from "@/server/attendance";
import { getOffice } from "@/server/office";

/** Una marca lista para mostrar. */
export type ShownMark = Omit<MarkView, "at"> & { time: string };

export const showMark = ({ at, ...mark }: MarkView): ShownMark => ({ ...mark, time: laPazTime(at) });

/** Lo que necesita la pantalla del pasante, en valores que viajan como JSON. */
export type HomeState = {
  /** Hora del servidor en milisegundos. */
  now: number;
  /** Fecha de las marcas que se muestran. */
  date: string;
  next: MarkKind;
  marks: ShownMark[];
  minutes: number;
  description: string | null;
  asksLocation: boolean;
  /** Días por los que preguntó su supervisor. */
  questions: string[];
};

export async function loadHome(internId: string): Promise<HomeState | null> {
  const now = new Date();
  const [today, office, questions] = await Promise.all([
    getToday(internId, now), getOffice(), getQuestions(internId),
  ]);
  if (!today) return null;
  return {
    now: now.getTime(),
    date: laPazDate(now),
    next: today.next,
    marks: today.marks.map(showMark),
    minutes: toSegments(today.marks).reduce((sum, { minutes }) => sum + (minutes ?? 0), 0),
    description: today.description,
    asksLocation: office !== null,
    questions,
  };
}
