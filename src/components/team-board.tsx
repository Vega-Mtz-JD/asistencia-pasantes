import Link from "next/link";
import { AttendanceBars, HourBars } from "@/components/charts";
import { STATE_STYLES, StateName } from "@/components/day-state";
import { CALENDAR_LABELS, CALENDAR_STATES } from "@/lib/calendar";
import { formatDay } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Team, TeamPerson } from "@/server/team";

const ORDER = { in: 0, waiting: 1, out: 2, off: 3 };
const describe = ({ today, at }: TeamPerson) =>
  today === "in" ? `llegó ${at}` : today === "out" ? `se fue ${at}` : today === "waiting" ? "todavía no marcó" : "hoy no le toca";

/** Los gráficos del equipo y una fila por pasante. */
export function TeamBoard({ team: { people, attendance, areas }, byArea }: { team: Team; byArea: boolean }) {
  return (
    <div className="grid gap-10">
      <section aria-label="Avance del equipo"
        className={cn("grid gap-8 rounded-xl border bg-card p-4 sm:p-6 md:grid-cols-2", byArea && "lg:grid-cols-3")}>
        <HourBars title="Horas aceptadas este mes" rows={people.map(({ name, acceptedHours }) => ({ name, hours: acceptedHours }))} />
        <AttendanceBars days={attendance} />
        {byArea && <HourBars title="Horas por área este mes" rows={areas.map(({ name, acceptedHours }) => ({ name, hours: acceptedHours }))} />}
      </section>
      <section aria-labelledby="equipo" className="grid gap-3">
        <h2 id="equipo" className="text-2xl font-semibold">Equipo</h2>
        <ul className="divide-y rounded-xl border bg-card">
          {[...people].sort((a, b) => ORDER[a.today] - ORDER[b.today]).map((person) => <Row key={person.internId} person={person} />)}
        </ul>
        <ul aria-label="Qué significa cada color" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {CALENDAR_STATES.map((state) => <li key={state}><StateName state={state} /></li>)}
        </ul>
      </section>
    </div>
  );
}

function Row({ person }: { person: TeamPerson }) {
  const { internId, name, areaName, today, week, acceptedHours, toReview } = person;
  return (
    <li className="grid grid-cols-2 items-center gap-x-6 gap-y-3 p-4 sm:px-6 lg:grid-cols-[1.4fr_1fr_12rem_0.6fr_0.7fr_auto]">
      <div className="col-span-2 min-w-0 lg:col-span-1">
        <p className="font-semibold break-words">{name}</p>
        <p className="text-sm break-words text-muted-foreground">{areaName}</p>
      </div>
      <Fact label="Hoy"><span className={today === "in" ? "" : "text-muted-foreground"}>{describe(person)}</span></Fact>
      <Fact label="Esta semana" className="col-span-2 sm:col-span-1">
        <span className="flex flex-wrap gap-1">
          {week.map(({ date, state }) => (
            <span key={date} className={cn("grid size-6 place-items-center rounded text-xs font-medium", state ? STATE_STYLES[state] : "text-muted-foreground")}>
              <span aria-hidden="true">{Number(date.slice(8))}</span>
              <span className="sr-only">{formatDay(date)}: {state ? CALENDAR_LABELS[state] : "sin estado"}. </span>
            </span>
          ))}
        </span>
      </Fact>
      <Fact label="Este mes">{acceptedHours} h</Fact>
      <Fact label="Por revisar">{toReview === 1 ? "1 día" : `${toReview} días`}</Fact>
      <Link href={`/equipo/${internId}`}
        className="col-span-2 w-fit rounded py-2 font-semibold text-primary underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring lg:col-span-1">
        Ver calendario<span className="sr-only"> de {name}</span>
      </Link>
    </li>
  );
}

const Fact = ({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) => (
  <div className={cn("grid content-start gap-0.5", className)}>
    <p className="text-sm text-muted-foreground">{label}</p>
    <div className="tabular-nums">{children}</div>
  </div>
);
