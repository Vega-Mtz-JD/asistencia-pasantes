import { AttendanceBars, HourBars } from "@/components/charts";
import { StateName } from "@/components/day-state";
import { MonthMatrix } from "@/components/month-matrix";
import { TodayLine } from "@/components/today-line";
import { CALENDAR_STATES } from "@/lib/calendar";
import { monthName } from "@/lib/month";
import { laPazDate, laPazTime } from "@/lib/time";
import type { Team } from "@/server/team";

/** El mes del equipo, quién está hoy, lo que conviene mirar y los gráficos. */
export function TeamBoard({ team: { people, attendance, areas }, byArea, alerts }: {
  team: Team;
  byArea: boolean;
  alerts?: React.ReactNode;
}) {
  const now = new Date();
  const today = laPazDate(now);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      {/* En el celular, lo de hoy va antes que la tabla. */}
      <section aria-label="Equipo" className="grid min-w-0 gap-4 max-md:order-2">
        <h2 className="text-2xl font-semibold first-letter:uppercase">
          <span className="md:hidden">Esta semana</span><span className="max-md:hidden">{monthName(today.slice(0, 7))}</span>
        </h2>
        <MonthMatrix people={people} today={today} month={monthName(today.slice(0, 7))} />
        <ul aria-label="Qué significa cada color" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {CALENDAR_STATES.map((state) => <li key={state}><StateName state={state} /></li>)}
        </ul>
      </section>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 max-md:order-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <TodayLine people={people} now={laPazTime(now)} />
        {alerts}
      </div>
      <section aria-label="Avance del equipo" className="grid gap-x-14 gap-y-10 max-md:order-3 lg:grid-cols-2">
        <AttendanceBars days={attendance} />
        {byArea && <HourBars title="Horas por área este mes" rows={areas.map(({ name, acceptedHours }) => ({ name, hours: acceptedHours }))} />}
      </section>
    </div>
  );
}
