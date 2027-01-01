import type { TodayPerson } from "@/server/today";

const describe = ({ state, at }: TodayPerson) =>
  state === "in" ? `llegó ${at}` : state === "out" ? `se fue ${at}` : "todavía no marcó";

/** Quién está, a quién se espera y quién ya se fue. */
export function TodayPanel({ people }: { people: TodayPerson[] }) {
  const order = { in: 0, waiting: 1, out: 2, off: 3 };
  const expected = people.filter((person) => person.state !== "off").sort((a, b) => order[a.state] - order[b.state]);
  const off = people.filter((person) => person.state === "off");
  return (
    <section aria-labelledby="hoy" className="grid content-start gap-3">
      <h2 id="hoy" className="text-2xl font-semibold">Hoy</h2>
      {expected.length > 0 ? (
        <ul className="divide-y border-y">
          {expected.map((person) => (
            <li key={person.internId} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3">
              <span className="font-medium">{person.name}<span className="sr-only">, </span></span>
              <span className={person.state === "in" ? "tabular-nums" : "text-muted-foreground tabular-nums"}>{describe(person)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">Hoy no se espera a nadie.</p>
      )}
      {expected.length > 0 && off.length > 0 && (
        <p className="text-sm text-muted-foreground">Hoy no les toca: {off.map((person) => person.name).join(", ")}.</p>
      )}
    </section>
  );
}
