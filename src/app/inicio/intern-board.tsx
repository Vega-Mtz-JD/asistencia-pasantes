import Link from "next/link";
import { WeekBars } from "@/components/charts";
import { MonthCalendar } from "@/components/month-calendar";
import { MonthNav } from "@/components/month-nav";
import { currentMonth, lastMonth, monthName, shiftMonth } from "@/lib/month";
import { progressOf } from "@/lib/progress";
import { laPazDate } from "@/lib/time";
import { getCalendar } from "@/server/calendar";
import { getNotes } from "@/server/notes";
import { PendingDays } from "./pending-days";

const days = (count: number) => (count === 1 ? "1 día" : `${count} días`);

/** Cómo va el pasante: lo que suma, lo que le falta y su mes en colores. */
export async function InternBoard({ userId, month, questions }: { userId: string; month: string; questions: string[] }) {
  const [calendar, notes, before] = await Promise.all([
    getCalendar(userId, month), getNotes(userId, month),
    // Al comenzar un mes, lo que quedó del anterior sigue pendiente.
    month === currentMonth() ? getCalendar(userId, shiftMonth(month, -1)) : null,
  ]);
  if (!calendar) return null;
  const { acceptedHours, reviewHours, weeks } = progressOf(calendar.days);
  return (
    <div className="grid w-full max-w-7xl gap-x-14 gap-y-10 px-5 py-9 sm:px-10 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      {/* En el celular va primero: lo pendiente no queda al final de la página. */}
      <div className="grid content-start gap-7 xl:order-last">
        <section aria-label="Mi avance" className="grid gap-1 border-b pb-7">
          <p className="grid gap-1">
            <span className="text-6xl font-medium tracking-tight tabular-nums [font-stretch:118%] sm:text-7xl">{acceptedHours} h</span>
            <span className="text-muted-foreground">
              aceptadas en {monthName(month)}{reviewHours > 0 && `, y ${reviewHours} h más en revisión`}
            </span>
          </p>
          <p className="mt-3">
            En toda tu pasantía llevas <strong>{calendar.total.hours} horas aceptadas</strong> en {days(calendar.total.days)}.{" "}
            <Link href={`/asistencia?mes=${month}`} className="font-semibold text-primary underline underline-offset-4">Ver el historial</Link>
          </p>
        </section>
        <PendingDays days={[...(before?.days ?? []), ...calendar.days]} questions={questions} />
      </div>
      <div className="grid min-w-0 content-start gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-2xl font-semibold first-letter:uppercase">{monthName(month)}</h2>
          <MonthNav path="/inicio" month={month} last={lastMonth()} scroll={false} />
        </div>
        <section aria-label="Mi calendario">
          <MonthCalendar key={month} days={calendar.days} weeks={weeks} notes={notes} today={laPazDate(new Date())}
            mode={{ kind: "own", since: calendar.since }} />
        </section>
        {/* Desde una pantalla mediana, las horas van al lado de cada semana. */}
        <div className="mt-4 md:hidden"><WeekBars title="Mis horas por semana" weeks={weeks} /></div>
      </div>
    </div>
  );
}
