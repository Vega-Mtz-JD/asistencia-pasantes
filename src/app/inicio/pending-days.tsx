import { ChevronRight, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { STATE_STYLES } from "@/components/day-state";
import type { CalendarDay } from "@/lib/calendar";
import { formatDay } from "@/lib/time";
import { cn } from "@/lib/utils";

const SHOWN = 4;
type Item = { date: string; fix: boolean; label: string; hint?: string };

/** Los días que esperan algo del pasante. Primero lo que pidió su supervisor, aunque sea de otro mes. */
export function PendingDays({ days, questions }: { days: CalendarDay[]; questions: string[] }) {
  const items: Item[] = questions.map((date) => ({
    date, fix: true, label: `Tu supervisor te pide corregir el ${formatDay(date)}`,
    hint: days.find((day) => day.date === date)?.comment ?? undefined,
  }));
  for (const { date, state } of days) {
    if (questions.includes(date)) continue;
    if (state === "fix") items.push({ date, fix: true, label: `Corregir el ${formatDay(date)}`, hint: "Falta la hora de salida" });
    if (state === "empty") items.push({ date, fix: false, label: `Llenar el ${formatDay(date)}`, hint: "Sin registro" });
  }
  const list = (some: Item[]) => (
    <ul className="divide-y">
      {some.map(({ date, fix, label, hint }) => (
        <li key={date}>
          <Link href={`/asistencia/${date}${fix ? "" : "?editar"}`}
            className="group flex items-center gap-3.5 rounded-lg py-3.5 outline-none focus-visible:ring-3 focus-visible:ring-ring">
            <span aria-hidden="true" className={cn("grid size-9 shrink-0 place-items-center rounded-lg", STATE_STYLES[fix ? "fix" : "empty"])}>
              {fix ? <Pencil className="size-4" /> : <Plus className="size-4" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium group-hover:underline group-hover:underline-offset-4">{label}</span>
              {hint && <span className="line-clamp-2 text-sm break-words text-muted-foreground">{hint}</span>}
            </span>
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-labelledby="falta" className="grid gap-1">
      <h2 id="falta" className="text-2xl font-semibold">Te falta</h2>
      {items.length === 0 ? <p className="mt-2 text-muted-foreground">Estás al día</p> : list(items.slice(0, SHOWN))}
      {items.length > SHOWN && (
        <details>
          <summary className="w-fit cursor-pointer rounded py-2 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring">
            Ver {items.length - SHOWN} más
          </summary>
          {list(items.slice(SHOWN))}
        </details>
      )}
    </section>
  );
}
