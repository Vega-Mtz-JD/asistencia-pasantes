import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { formatDay } from "@/lib/time";
import { requireUser } from "@/server/guard";
import { listReviewable } from "@/server/review";

export const metadata: Metadata = { title: "Revisión" };

type Person = Awaited<ReturnType<typeof listReviewable>>[number];

const summary = ({ pending, reviewedThrough }: Person) => {
  if (pending) return pending === 1 ? "1 día por revisar" : `${pending} días por revisar`;
  return reviewedThrough ? `Revisado hasta el ${formatDay(reviewedThrough)}` : "Todavía no tiene días para revisar";
};

export default async function ReviewListPage() {
  const user = await requireUser("supervisor");
  const people = await listReviewable(user.id);
  return (
    <AppShell user={user} title="Revisión">
      {people.length === 0 ? (
        <p className="max-w-prose text-lg">
          Todavía no tienes pasantes asignados. Pide al administrador que te los asigne.
        </p>
      ) : (
        <ul className="divide-y border-y">
          {people.map((person) => (
            <li key={person.internId}>
              <Link href={`/revision/${person.internId}`}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-lg px-2 py-5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring">
                <span className="grid">
                  <span className="text-lg font-semibold">{person.name}</span>
                  <span className="text-muted-foreground">{person.areaName}</span>
                </span>
                <span className="grid sm:text-right">
                  <span className={person.pending ? "font-medium" : "text-muted-foreground"}>{summary(person)}</span>
                  {person.answered > 0 && <span className="text-primary">{person.answered} con respuesta</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}
