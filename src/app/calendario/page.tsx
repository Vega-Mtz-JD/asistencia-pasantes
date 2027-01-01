import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { MonthCalendar } from "@/components/month-calendar";
import { MonthNav } from "@/components/month-nav";
import { lastMonth, monthName, readMonth } from "@/lib/month";
import { laPazDate } from "@/lib/time";
import { getHolidayCalendar } from "@/server/calendar";
import { requireUser } from "@/server/guard";
import { getNotes } from "@/server/notes";

export const metadata: Metadata = { title: "Calendario" };

/** Feriados y notas propias. El pasante tiene su calendario en el inicio. */
export default async function CalendarPage({ searchParams }: PageProps<"/calendario">) {
  const user = await requireUser("admin", "supervisor", "staff", "viewer");
  const month = readMonth((await searchParams).mes, lastMonth());
  const [days, notes] = await Promise.all([getHolidayCalendar(month), getNotes(user.id, month)]);
  return (
    <AppShell user={user} title="Calendario">
      <div className="grid gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-2xl font-semibold first-letter:uppercase">{monthName(month)}</h2>
          <MonthNav path="/calendario" month={month} last={lastMonth()} scroll={false} />
        </div>
        <section aria-label="Mi calendario" className="rounded-xl border bg-card p-4 sm:p-6">
          <MonthCalendar key={month} days={days} notes={notes} today={laPazDate(new Date())}
            mode={{ kind: "general", editsHolidays: user.role === "admin" }} />
        </section>
      </div>
    </AppShell>
  );
}
