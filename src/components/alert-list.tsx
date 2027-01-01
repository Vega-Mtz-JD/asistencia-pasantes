import Link from "next/link";
import { describeAlert, type Alert } from "@/lib/alert";

type Person = { internId: string; name: string; alerts: Alert[] };
const FIRST = 5;

/** Pistas que merecen una mirada. Al revisar esos días, se van. */
export function AlertList({ people, href }: { people: Person[]; href: (person: Person) => string }) {
  const rows = (some: Person[]) => (
    <ul className="divide-y border-y">
      {some.map((person) => (
        <li key={person.internId} className="grid gap-1 py-3">
          <Link href={href(person)} className="w-fit font-semibold text-primary underline underline-offset-4">{person.name}</Link>
          {person.alerts.map((alert) => <p key={alert.kind}>{describeAlert(alert)}</p>)}
        </li>
      ))}
    </ul>
  );
  const rest = people.slice(FIRST);
  return (
    <section aria-labelledby="para-mirar" className="grid content-start gap-3">
      <h2 id="para-mirar" className="text-2xl font-semibold">Para mirar</h2>
      {people.length ? rows(people.slice(0, FIRST)) : <p className="text-muted-foreground">Nada pendiente de mirar.</p>}
      {rest.length > 0 && (
        <details>
          <summary className="w-fit cursor-pointer rounded py-1 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            Ver {rest.length} más
          </summary>
          <div className="mt-3">{rows(rest)}</div>
        </details>
      )}
    </section>
  );
}
