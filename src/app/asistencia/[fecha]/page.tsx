import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { DayFacts, LastReview, PendingCorrection } from "@/components/day-facts";
import { awaitsCorrection, isClosed, REVIEW_LABELS } from "@/lib/day";
import { describeHalves } from "@/lib/shift";
import { formatDay } from "@/lib/time";
import { requireUser } from "@/server/guard";
import { getCalendar } from "@/server/calendar";
import { getOwnDay } from "@/server/review";
import { DayActions } from "./day-actions";

export const metadata: Metadata = { title: "Mi día" };

export default async function DayPage({ params, searchParams }: PageProps<"/asistencia/[fecha]">) {
  const user = await requireUser("intern");
  const { fecha } = await params;
  const { editar } = await searchParams;
  const found = await getOwnDay(user.id, fecha);
  if (!found) notFound();
  const { day, isToday } = found;
  const name = formatDay(fecha);
  const closed = day !== null && isClosed(day.status);
  const vacant = !day?.segments.length;
  // Lo que le devolvieron, o lo que retiró de un día vacío, para no escribirlo otra vez.
  const previous = day?.correction && (day.correction.status === "rejected" || (vacant && day.correction.status === "withdrawn"))
    ? day.correction : null;
  const returned = vacant && day?.status === "observed" && day.correction !== null;
  const empty = ((await getCalendar(user.id, fecha.slice(0, 7)))?.days ?? [])
    .filter(({ date, state }) => state === "empty" && date !== fecha).map(({ date }) => date);
  const next = empty.find((date) => date > fecha) ?? empty[0];

  return (
    <AppShell user={user} title={name[0].toUpperCase() + name.slice(1)}>
      <div className="grid max-w-2xl gap-6">
        <Link href={`/asistencia?mes=${fecha.slice(0, 7)}`} className="justify-self-start font-semibold text-primary underline underline-offset-4">
          Volver a mi asistencia
        </Link>
        {day ? (
          <div className="grid gap-3">
            {!isToday && day.visible && <p className="font-medium">{REVIEW_LABELS[day.status]}{day.halfDays && `. Suma ${describeHalves(day.halfDays)}`}</p>}
            <DayFacts day={day} />
            <LastReview day={day} />
            <PendingCorrection day={day} title="Enviaste este día a tu supervisor" />
          </div>
        ) : (
          <p className="text-lg">Sin registro</p>
        )}
        {closed && (
          <p className="text-muted-foreground">
            Este día ya está cerrado. Si hay un error, pide a tu supervisor que lo reabra.
          </p>
        )}
        {isToday && <p className="text-muted-foreground">Podrás corregir este día desde mañana.</p>}
        <DayActions
          key={fecha}
          startOpen={editar !== undefined || returned}
          returned={returned}
          date={fecha}
          version={day?.version ?? null}
          question={day?.status === "observed" ? { id: day.id, version: day.version } : null}
          current={day?.segments.map(({ start, end }) => ({ start, end })) ?? []}
          previous={previous?.proposed ?? null}
          saved={day?.description ?? ""}
          description={previous?.description ?? day?.description ?? ""}
          next={next ? { href: `/asistencia/${next}?editar`, label: `Siguiente día sin llenar: ${formatDay(next)}` } : null}
          asked={day && !closed && awaitsCorrection(day) ? day.correction!.id : null}
          canCorrect={!isToday && !closed && !(day && awaitsCorrection(day))}
        />
      </div>
    </AppShell>
  );
}
