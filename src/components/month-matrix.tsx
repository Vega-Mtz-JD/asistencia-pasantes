"use client";

import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { STATE_STYLES } from "@/components/day-state";
import { Button } from "@/components/ui/button";
import { CALENDAR_LABELS } from "@/lib/calendar";
import { matrixDays } from "@/lib/matrix";
import { formatDay } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { TeamPerson } from "@/server/team";

const SHOWN = 12;
const toReviewText = (count: number) => (count === 0 ? "Al día" : count === 1 ? "1 por revisar" : `${count} por revisar`);

/** Una fila por pasante y una columna por día. En el celular, solo los días de esta semana. */
export function MonthMatrix({ people, today, month }: { people: TeamPerson[]; today: string; month: string }) {
  const [all, setAll] = useState(false);
  const days = matrixDays(people, today);
  const column = ({ thisWeek, thisMonth, startsWeek }: (typeof days)[number]) =>
    cn("px-0.5", !thisWeek && "max-md:hidden", !thisMonth && "md:hidden", startsWeek ? "w-7 md:w-9 md:pl-2.5" : "w-7");
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      {/* Si el mes no entra, se mueve la tabla y no la página. */}
      <div role="region" aria-label="Tabla del mes" tabIndex={0}
        className="-m-1 overflow-x-auto rounded p-1 outline-none focus-visible:ring-3 focus-visible:ring-ring">
        <table className="w-full border-collapse">
          <caption className="sr-only">Días de cada pasante en {month}</caption>
          <thead>
            <tr className="text-xs text-muted-foreground sm:text-sm">
              <th scope="col" className="pb-2.5 text-left font-normal">Pasante</th>
              {days.map((day) => (
                <th key={day.date} scope="col" className={cn(column(day), "pb-2.5 text-center font-normal", day.date === today && "font-semibold text-foreground")}>
                  <span aria-hidden="true">{Number(day.date.slice(8))}</span><span className="sr-only">{formatDay(day.date)}</span>
                </th>
              ))}
              <th scope="col" className="pb-2.5 pl-4 text-left font-normal max-lg:hidden">Revisión</th>
              <th scope="col" className="pb-2.5 pl-3 text-right font-normal">Horas</th>
            </tr>
          </thead>
          <tbody>
            {(all ? people : people.slice(0, SHOWN)).map((person, row) => {
              const stateOf = new Map(person.month.map(({ date, state }) => [date, state]));
              return (
                <tr key={person.internId} className="border-t">
                  <th scope="row" className="min-w-24 py-2.5 pr-2 text-left font-normal md:min-w-40">
                    <div className="flex items-center gap-3">
                      <span className="max-sm:hidden"><Avatar id={person.internId} name={person.name} /></span>
                      <div className="min-w-0 leading-snug">
                        <Link href={`/equipo/${person.internId}`} aria-label={`Ver calendario de ${person.name}`}
                          className="rounded font-semibold [overflow-wrap:anywhere] underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring">
                          {person.name}
                        </Link>
                        <p className="line-clamp-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">{person.areaName}</p>
                        {person.toReview > 0 && <p className="text-sm lg:hidden">{toReviewText(person.toReview)}</p>}
                      </div>
                    </div>
                  </th>
                  {days.map((day, i) => {
                    const state = stateOf.get(day.date);
                    return (
                      <td key={day.date} className={column(day)}>
                        {state ? (
                          <span style={{ animationDelay: `${Math.min(row, SHOWN) * 25 + i * 14}ms` }}
                            className={cn("pop mx-auto block h-7 max-w-8 min-w-3 rounded-[5px]", STATE_STYLES[state])}>
                            <span className="sr-only">{CALENDAR_LABELS[state]}</span>
                          </span>
                        ) : <span className="sr-only">Sin estado</span>}
                      </td>
                    );
                  })}
                  <td className={cn("pl-4 text-sm whitespace-nowrap max-lg:hidden", !person.toReview && "text-muted-foreground")}>
                    {toReviewText(person.toReview)}
                  </td>
                  <td className="pl-3 text-right text-lg font-semibold whitespace-nowrap tabular-nums [font-stretch:112%]">{person.acceptedHours} h</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!all && people.length > SHOWN && (
        <Button type="button" variant="outline" className="h-11 w-fit px-5 text-base" onClick={() => setAll(true)}>
          Ver los {people.length} pasantes
        </Button>
      )}
    </div>
  );
}
