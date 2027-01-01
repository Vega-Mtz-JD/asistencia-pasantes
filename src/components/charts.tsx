import { Swatch } from "@/components/day-state";
import { CALENDAR_LABELS } from "@/lib/calendar";
import type { DayCounts, Week } from "@/lib/progress";
import { formatDay } from "@/lib/time";
import type { Team } from "@/server/team";

const dayOfMonth = (date: string) => Number(date.slice(8));
export const weekName = ({ from, to }: Pick<Week, "from" | "to">) =>
  from === to ? String(dayOfMonth(from)) : `${dayOfMonth(from)} al ${dayOfMonth(to)}`;
/** Una altura que crece con el valor y deja ver los pequeños. */
const sizeOf = (value: number, max: number) => `${value ? Math.max(4, (value / max) * 100) : 0}%`;

function Chart({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <figure className="grid content-start gap-4">
      <figcaption className="text-lg font-semibold">{title}</figcaption>
      {children}
    </figure>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-muted-foreground">{children}</p>;

/** Horas de cada semana: las aceptadas abajo y las que esperan revisión encima. */
export function WeekBars({ title, weeks }: { title: string; weeks: Week[] }) {
  const max = Math.max(...weeks.map((week) => week.acceptedHours + week.reviewHours), 0);
  return (
    <Chart title={title}>
      {max === 0 ? <Empty>Todavía no hay horas en este mes.</Empty> : (
        <>
          <ol className="flex gap-2 sm:gap-4">
            {weeks.map((week) => {
              const total = week.acceptedHours + week.reviewHours;
              return (
                <li key={week.from} className="grid min-w-0 flex-1 gap-1.5 text-center">
                  <span className="sr-only">
                    Del {weekName(week)}: {week.acceptedHours} horas aceptadas y {week.reviewHours} en revisión
                  </span>
                  <div aria-hidden="true" className="flex h-36 flex-col items-center justify-end gap-0.5 border-b border-input">
                    <span className="text-sm tabular-nums">{total > 0 && `${total} h`}</span>
                    <div className="flex w-full max-w-10 flex-col justify-end gap-0.5" style={{ height: `${(total / max) * 78}%` }}>
                      {week.reviewHours > 0 && <div className="rounded-t bg-day-review" style={{ flex: week.reviewHours }} />}
                      {week.acceptedHours > 0 && (
                        <div className={week.reviewHours ? "bg-day-accepted" : "rounded-t bg-day-accepted"} style={{ flex: week.acceptedHours }} />
                      )}
                    </div>
                  </div>
                  <span aria-hidden="true" className="text-xs text-muted-foreground sm:text-sm">{weekName(week)}</span>
                </li>
              );
            })}
          </ol>
          <p aria-hidden="true" className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <span className="inline-flex items-center gap-2"><Swatch state="accepted" />Aceptadas</span>
            <span className="inline-flex items-center gap-2"><Swatch state="review" />En revisión</span>
          </p>
        </>
      )}
    </Chart>
  );
}

const RING = [
  ["accepted", "var(--day-accepted)"], ["review", "var(--day-review)"], ["fix", "var(--day-fix)"],
  ["empty", "var(--day-empty)"], ["closed", "var(--day-closed)"],
] as const;

/** Cómo se reparten los días del mes, con las horas aceptadas al centro. */
export function DayRing({ title, counts, hours }: { title: string; counts: DayCounts; hours: number }) {
  const present = RING.filter(([state]) => counts[state] > 0);
  const total = present.reduce((sum, [state]) => sum + counts[state], 0);
  // Un círculo de 100 de contorno: cada parte es un porcentaje.
  const radius = 100 / (2 * Math.PI);
  const gap = present.length > 1 ? 1.2 : 0;
  const arcs = present.map(([state, color], i) => ({
    state, color,
    from: present.slice(0, i).reduce((sum, [other]) => sum + (counts[other] / total) * 100, 0),
    size: (counts[state] / total) * 100,
  }));
  return (
    <Chart title={title}>
      {total === 0 ? <Empty>Todavía no hay días en este mes.</Empty> : (
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <svg viewBox="0 0 40 40" className="size-36 shrink-0" aria-hidden="true">
            <g fill="none" strokeWidth="5" transform="rotate(-90 20 20)">
              {arcs.map(({ state, color, from, size }) => (
                <circle key={state} cx="20" cy="20" r={radius} stroke={color}
                  strokeDasharray={`${size - gap} ${100 - size + gap}`} strokeDashoffset={-from} />
              ))}
            </g>
            <text x="20" y="20.5" textAnchor="middle" className="fill-foreground text-[6.5px] font-semibold">{hours} h</text>
            <text x="20" y="25" textAnchor="middle" className="fill-muted-foreground text-[3.2px]">aceptadas</text>
          </svg>
          <ul className="grid gap-1.5">
            {present.map(([state]) => (
              <li key={state} className="flex items-center gap-2">
                <Swatch state={state} /><strong className="tabular-nums">{counts[state]}</strong> {state === "accepted" && counts[state] > 1 ? "aceptados" : CALENDAR_LABELS[state].toLowerCase()}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Chart>
  );
}

const SHOWN = 8;

/** Horas por persona o por área, de mayor a menor. */
export function HourBars({ title, rows }: { title: string; rows: { name: string; hours: number }[] }) {
  const max = Math.max(...rows.map((row) => row.hours), 0);
  const sorted = [...rows].sort((a, b) => b.hours - a.hours);
  const list = (some: typeof rows) => (
    <ul className="grid gap-3">
      {some.map(({ name, hours }, i) => (
        <li key={`${name} ${i}`} className="grid gap-1">
          <span className="flex justify-between gap-4">
            <span className="truncate">{name}</span><span className="shrink-0 tabular-nums">{hours} h</span>
          </span>
          <span aria-hidden="true" className="h-3 rounded-r bg-muted">
            <span className="block h-full rounded-r bg-day-accepted" style={{ width: sizeOf(hours, max) }} />
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <Chart title={title}>
      {max === 0 ? <Empty>Todavía no hay horas aceptadas en este mes.</Empty> : (
        <>
          {list(sorted.slice(0, SHOWN))}
          {sorted.length > SHOWN && (
            <details>
              <summary className="w-fit cursor-pointer rounded py-1 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring">
                Ver {sorted.length - SHOWN} más
              </summary>
              <div className="mt-3">{list(sorted.slice(SHOWN))}</div>
            </details>
          )}
        </>
      )}
    </Chart>
  );
}

/** Cuántos vinieron de los que se esperaba, cada día de la semana. */
export function AttendanceBars({ days }: { days: Team["attendance"] }) {
  return (
    <Chart title="Asistencia de esta semana">
      {days.length === 0 ? <Empty>Esta semana todavía no se esperó a nadie.</Empty> : (
        <ol className="flex gap-1">
          {days.map(({ date, present, expected }) => (
            <li key={date} className="grid min-w-0 max-w-20 flex-1 gap-1.5 text-center">
              <span className="sr-only">{formatDay(date)}: {present} de {expected}</span>
              <span aria-hidden="true" className="text-sm whitespace-nowrap tabular-nums">{present} de {expected}</span>
              <div aria-hidden="true" className="mx-auto flex h-28 w-full max-w-10 items-end overflow-hidden rounded-t bg-muted">
                <div className="w-full rounded-t bg-day-accepted" style={{ height: sizeOf(present, expected) }} />
              </div>
              <span aria-hidden="true" className="text-xs whitespace-nowrap text-muted-foreground sm:text-sm">{formatDay(date).slice(0, 3)} {dayOfMonth(date)}</span>
            </li>
          ))}
        </ol>
      )}
    </Chart>
  );
}
