import Link from "next/link";
import { DayRing, WeekBars } from "@/components/charts";
import { MonthCalendar } from "@/components/month-calendar";
import { MonthNav } from "@/components/month-nav";
import { lastMonth, monthName } from "@/lib/month";
import { progressOf } from "@/lib/progress";
import { laPazDate } from "@/lib/time";
import { getCalendar } from "@/server/calendar";
import { getNotes } from "@/server/notes";

const days = (count: number) => (count === 1 ? "1 día" : `${count} días`);

/** Cómo va el pasante: resumen del mes, calendario y gráficos. */
export async function InternBoard({ userId, month }: { userId: string; month: string }) {
  const [calendar, notes] = await Promise.all([getCalendar(userId, month), getNotes(userId, month)]);
  if (!calendar) return null;
  const { acceptedHours, reviewHours, counts, weeks } = progressOf(calendar.days);
  const summary = [
    ["Horas aceptadas", `${acceptedHours} h`, days(counts.accepted)],
    ["En revisión", days(counts.review), `${reviewHours} h si se aceptan`],
    ["Por corregir", days(counts.fix), counts.fix ? "Te toca a ti" : "Nada pendiente"],
    ["Sin llenar", days(counts.empty), counts.empty ? "Puedes completarlos" : "Nada pendiente"],
  ];
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-5 py-8 sm:px-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-semibold first-letter:uppercase">{monthName(month)}</h2>
        <MonthNav path="/inicio" month={month} last={lastMonth()} scroll={false} />
      </div>
      <dl className="grid grid-cols-2 overflow-hidden rounded-xl border bg-card lg:grid-cols-4">
        {summary.map(([label, value, hint]) => (
          <div key={label} className="grid content-start gap-0.5 border-t border-l p-4 -mt-px -ml-px">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
            <dd className="text-sm text-muted-foreground">{hint}</dd>
          </div>
        ))}
      </dl>
      <section aria-label="Mi calendario" className="rounded-xl border bg-card p-4 sm:p-6">
        <MonthCalendar key={month} days={calendar.days} notes={notes} today={laPazDate(new Date())}
          mode={{ kind: "own", since: calendar.since }} />
      </section>
      <section aria-label="Mi avance" className="grid gap-8 rounded-xl border bg-card p-4 sm:p-6 md:grid-cols-2">
        <WeekBars title="Mis horas por semana" weeks={weeks} />
        <DayRing title="Cómo van mis días" counts={counts} hours={acceptedHours} />
      </section>
      <p>
        En toda tu pasantía llevas <strong>{calendar.total.hours} horas aceptadas</strong> en {days(calendar.total.days)}.{" "}
        <Link href={`/asistencia?mes=${month}`} className="font-semibold text-primary underline underline-offset-4">Ver el historial</Link>
      </p>
    </div>
  );
}
