import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { StateName } from "@/components/day-state";
import { MonthNav } from "@/components/month-nav";
import type { CalendarDay } from "@/lib/calendar";
import { countsHours, REVIEW_LABELS } from "@/lib/day";
import { monthName, readMonth } from "@/lib/month";
import { progressOf, WEEK_LABELS, type Week } from "@/lib/progress";
import { describeHalves } from "@/lib/shift";
import { addDays, formatDay, laPazDate } from "@/lib/time";
import { describeSegment } from "@/lib/workday";
import { getCalendar } from "@/server/calendar";
import { requireUser } from "@/server/guard";
import { getNotes } from "@/server/notes";
import { DayPicker } from "./day-picker";

export const metadata: Metadata = { title: "Mi asistencia" };

const link = "underline decoration-border underline-offset-4 outline-none hover:decoration-current focus-visible:ring-3 focus-visible:ring-ring";

export default async function AttendancePage({ searchParams }: PageProps<"/asistencia">) {
  const user = await requireUser("intern");
  const month = readMonth((await searchParams).mes);
  const [data, notes] = await Promise.all([getCalendar(user.id, month), getNotes(user.id, month)]);
  const name = monthName(month);
  if (!data)
    return (
      <AppShell user={user} title="Mi asistencia">
        <p className="text-lg">Faltan datos en tu cuenta. Pide al administrador que los complete.</p>
      </AppShell>
    );

  const today = laPazDate(new Date());
  const { acceptedHours, reviewHours, weeks } = progressOf(data.days);
  /** Lo que hay para contar de una semana, del día más reciente al más antiguo. */
  const shown = weeks
    .map((week) => ({
      week, days: week.days.filter(({ date, state, segments }) =>
        date <= today && (state !== null || segments.length > 0 || notes[date])).reverse(),
    }))
    .filter(({ days }) => days.length > 0)
    .reverse();

  return (
    <AppShell user={user} title="Mi asistencia">
      <div className="grid gap-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold first-letter:uppercase">{name}</h2>
            {shown.length > 0 && (
              <p className="text-lg">{acceptedHours} h aceptadas{reviewHours > 0 && ` y ${reviewHours} h en revisión`}</p>
            )}
          </div>
          <MonthNav path="/asistencia" month={month} />
        </div>
        {shown.length === 0 && <p>No hay registros en {name}.</p>}
        {shown.map(({ week, days }) => <WeekHistory key={week.from} week={week} days={days} notes={notes} />)}
        <DayPicker min={data.since} max={addDays(today, -1)} />
      </div>
    </AppShell>
  );
}

function WeekHistory({ week, days, notes }: { week: Week; days: CalendarDay[]; notes: Record<string, string> }) {
  const id = `semana-${week.from}`;
  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b bg-muted px-4 py-3 sm:px-6">
        <h3 id={id} className="font-semibold">
          {week.from === week.to ? `Día ${Number(week.from.slice(8))}`
            : `Semana del ${Number(week.from.slice(8))} al ${Number(week.to.slice(8))}`}
        </h3>
        {week.state !== "none" && (
          <p className="tabular-nums">
            {WEEK_LABELS[week.state]}. {week.acceptedHours} h aceptadas
            {week.reviewHours > 0 && `, ${week.reviewHours} h en revisión`}
          </p>
        )}
      </div>
      <ul className="divide-y">
        {days.map((day) => (
          <li key={day.date} className="grid gap-x-6 gap-y-1 px-4 py-4 sm:grid-cols-[13rem_10rem_1fr] sm:px-6">
            <div className="grid content-start gap-1">
              <p className="font-semibold first-letter:uppercase">
                <Link href={`/asistencia/${day.date}`} className={link}>{formatDay(day.date)}</Link>
              </p>
              {day.segments.map((segment) => (
                <p key={segment.start} className="tabular-nums">{describeSegment(segment)}</p>
              ))}
            </div>
            <div className="grid content-start gap-1">
              <p>{day.state ? <StateName state={day.state} /> : "En curso"}</p>
              <p className="text-sm text-muted-foreground">
                {day.halfDays ? `Suma ${describeHalves(day.halfDays)}`
                  : !countsHours(day.status) ? REVIEW_LABELS[day.status]
                  : day.state === "review" && day.suggested && `Sumará ${describeHalves(day.suggested)}`}
              </p>
            </div>
            <div className="grid content-start gap-1 break-words whitespace-pre-line">
              {day.holiday && <p>Feriado: {day.holiday}</p>}
              {day.description && <p className="max-w-prose">{day.description}</p>}
              {day.comment && <p className="max-w-prose"><span className="text-muted-foreground">Qué corregir: </span>{day.comment}</p>}
              {notes[day.date] && <p className="max-w-prose"><span className="text-muted-foreground">Mi nota: </span>{notes[day.date]}</p>}
              {(day.filledLater || day.corrected) && (
                <p className="text-sm text-muted-foreground">{day.filledLater ? "Llenado después" : "Corregido"}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
