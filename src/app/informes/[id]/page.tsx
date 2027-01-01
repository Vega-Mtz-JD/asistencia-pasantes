import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { DayFacts, LastReview, PendingCorrection } from "@/components/day-facts";
import { FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
import { REVIEW_LABELS } from "@/lib/day";
import { dayFigures } from "@/lib/report";
import { describeHalves } from "@/lib/shift";
import { formatDay } from "@/lib/time";
import { formatDuration } from "@/lib/workday";
import { requireUser } from "@/server/guard";
import { getInternDays } from "@/server/reports";
import { Figures, HowItCounts } from "../figures";
import { readQuery, toQuery } from "../query";
import { Downloads, linkStyle, MonthLinks, RangeFields } from "../range-fields";

export const metadata: Metadata = { title: "Informe de un pasante" };

/** Los días de un pasante, solo para mirar. Decidir se hace en la revisión. */
export default async function InternReportPage({ params, searchParams }: PageProps<"/informes/[id]">) {
  const user = await requireUser("admin", "supervisor", "viewer");
  const { range, error } = readQuery(await searchParams);
  const { id } = await params;
  const report = await getInternDays(user.id, id, range);
  if (!report) notFound();
  const { row, days } = report;
  const late = new Map(row.days.map((day) => [day.date, dayFigures(day).lateMinutes]));

  return (
    <AppShell user={user} title={row.name}>
      <div className="grid gap-8">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div>
            <p className="text-lg">{row.areaName}{!row.active && ", cuenta inactiva"}</p>
            <p className="text-muted-foreground">
              {row.reviewedThrough ? `Revisado hasta el ${formatDay(row.reviewedThrough)}` : "Sin días revisados"}
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href={`/informes?${toQuery(range)}`} className={linkStyle}>Volver a informes</Link>
            {user.role === "supervisor" && <Link href={`/revision/${id}`} className={linkStyle}>Revisar</Link>}
          </div>
        </div>
        <Form key={toQuery(range)} action={`/informes/${id}`} className="grid gap-4 sm:grid-cols-2">
          <RangeFields {...range} />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 sm:col-span-full">
            <Button type="submit" className="h-11 px-5 text-base">Ver fechas</Button>
            <MonthLinks href={(month) => `/informes/${id}?${toQuery(month)}`} />
          </div>
        </Form>
        <FormError>{error}</FormError>
        {!error && (
          <>
            <Downloads query={toQuery({ ...range, internId: id })} />
            <Figures totals={row.totals} />
            {days.length === 0 && <p className="text-lg">Sin datos en estas fechas.</p>}
            <ol className="divide-y border-y empty:hidden">
              {days.map((day) => (
                <li key={day.id} className="grid gap-3 py-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <h2 className="text-lg font-semibold first-letter:uppercase">{formatDay(day.date)}</h2>
                    <p className="text-muted-foreground">{REVIEW_LABELS[day.status]}{day.halfDays && `. Suma ${describeHalves(day.halfDays)}`}</p>
                  </div>
                  <DayFacts day={day} />
                  {late.get(day.date)! > 0 && (
                    <p className="text-sm text-muted-foreground">
                      Llegó {formatDuration(late.get(day.date)!)} después de su hora
                    </p>
                  )}
                  <LastReview day={day} />
                  <PendingCorrection day={day} title="Pidió corregir este día" />
                </li>
              ))}
            </ol>
          </>
        )}
        <HowItCounts />
      </div>
    </AppShell>
  );
}
