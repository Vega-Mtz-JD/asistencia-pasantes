import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { DayRing, WeekBars } from "@/components/charts";
import { MonthCalendar } from "@/components/month-calendar";
import { MonthNav } from "@/components/month-nav";
import { lastMonth, monthName, readMonth } from "@/lib/month";
import { progressOf } from "@/lib/progress";
import { laPazDate } from "@/lib/time";
import { requireUser } from "@/server/guard";
import { getTeamCalendar } from "@/server/team";

export const metadata: Metadata = { title: "Calendario de un pasante" };

const link = "font-semibold text-primary underline underline-offset-4";

/** El mes de un pasante, solo para mirar. Decidir se hace en la revisión. */
export default async function TeamCalendarPage({ params, searchParams }: PageProps<"/equipo/[id]">) {
  const user = await requireUser("admin", "supervisor", "viewer");
  const { id } = await params;
  const month = readMonth((await searchParams).mes, lastMonth());
  const calendar = await getTeamCalendar(user.id, id, month);
  if (!calendar) notFound();
  const { acceptedHours, counts, weeks } = progressOf(calendar.days);
  return (
    <AppShell user={user} title={calendar.name}>
      <div className="grid gap-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p className="text-lg">{calendar.areaName}</p>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/inicio" className={link}>Volver al equipo</Link>
            <Link href={`/informes/${id}`} className={link}>Ver informe</Link>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-2xl font-semibold first-letter:uppercase">{monthName(month)}</h2>
          <MonthNav path={`/equipo/${id}`} month={month} last={lastMonth()} scroll={false} />
        </div>
        <section aria-label="Calendario" className="rounded-xl border bg-card p-4 sm:p-6">
          <MonthCalendar key={month} days={calendar.days} today={laPazDate(new Date())}
            mode={{ kind: "team", reviewHref: user.role === "supervisor" ? `/revision/${id}` : undefined }} />
        </section>
        <section aria-label="Avance" className="grid gap-8 rounded-xl border bg-card p-4 sm:p-6 md:grid-cols-2">
          <WeekBars title="Horas por semana" weeks={weeks} />
          <DayRing title="Cómo van sus días" counts={counts} hours={acceptedHours} />
        </section>
      </div>
    </AppShell>
  );
}
