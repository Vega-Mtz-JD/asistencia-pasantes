import { timelineHours } from "@/lib/matrix";
import { minutesOf } from "@/lib/workday";
import type { TeamPerson } from "@/server/team";

const SHOWN = 8;
const ORDER = { in: 0, out: 1, waiting: 2, off: 3 };
const describe = ({ today, at }: TeamPerson) =>
  today === "in" ? `llegó ${at}` : today === "out" ? `se fue ${at}` : "todavía no marcó";

/** Quién está hoy y desde cuándo, sobre una línea de horas. */
export function TodayLine({ people, now }: { people: TeamPerson[]; /** HH:MM */ now: string }) {
  const shown = people.filter(({ today }) => today !== "off").sort((a, b) => ORDER[a.today] - ORDER[b.today]);
  const off = people.length - shown.length;
  const [from, to] = timelineHours(shown.flatMap(({ segments }) => segments), now);
  const at = (time: string) => ((minutesOf(time) / 60 - from) / (to - from)) * 100;
  const list = (some: TeamPerson[]) => (
    <ul className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {some.map((person) => (
        <li key={person.internId} className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
          <p className="flex justify-between gap-4">
            <span className="truncate font-medium">{person.name}</span>
            <span className={person.today === "in" ? "shrink-0 tabular-nums" : "shrink-0 text-muted-foreground tabular-nums"}>{describe(person)}</span>
          </p>
          <div aria-hidden="true" className="relative h-4 overflow-hidden rounded bg-muted">
            {person.segments.map(({ start, end }) => (
              <span key={start} className={end ? "grow-in absolute inset-y-0 min-w-1 rounded bg-primary/70" : "grow-in absolute inset-y-0 min-w-1 rounded bg-day-accepted"}
                style={{ left: `${Math.min(at(start), 99)}%`, width: `${Math.max(0, at(end ?? now) - at(start))}%` }} />
            ))}
          </div>
        </li>
      ))}
    </ul>
  );
  const middle = Math.round((from + to) / 2);
  return (
    <section aria-labelledby="hoy" className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">
      <h2 id="hoy" className="text-2xl font-semibold">Hoy</h2>
      {shown.length === 0 ? <p className="text-muted-foreground">Hoy nadie tiene horario.</p> : (
        <>
          {list(shown.slice(0, SHOWN))}
          <p aria-hidden="true" className="relative flex justify-between text-sm text-muted-foreground tabular-nums">
            {[from, middle, to].map((hour) => <span key={hour}>{String(hour).padStart(2, "0")}:00</span>)}
          </p>
          {shown.length > SHOWN && (
            <details>
              <summary className="w-fit cursor-pointer rounded py-1 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring">
                Ver {shown.length - SHOWN} más
              </summary>
              <div className="mt-3">{list(shown.slice(SHOWN))}</div>
            </details>
          )}
          {off > 0 && <p className="text-sm text-muted-foreground">{off === 1 ? "A 1 pasante no le toca hoy." : `A ${off} pasantes no les toca hoy.`}</p>}
        </>
      )}
    </section>
  );
}
