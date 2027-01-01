import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { MonthNav } from "@/components/month-nav";
import { monthName, readMonth } from "@/lib/month";
import { formatDay } from "@/lib/time";
import { formatDuration, type Day } from "@/lib/workday";
import { getMonth } from "@/server/attendance";
import { requireUser } from "@/server/guard";

export const metadata: Metadata = { title: "Mi asistencia" };

const NOTES: Partial<Record<Day["status"], string>> = {
  working: "En curso",
  "missing-exit": "Sin salida",
  "no-record": "Sin registro",
};

export default async function AttendancePage({ searchParams }: PageProps<"/asistencia">) {
  const user = await requireUser("intern");
  const month = readMonth((await searchParams).mes);
  const data = await getMonth(user.id, month);
  const name = monthName(month);

  return (
    <AppShell user={user} title="Mi asistencia">
      {!data ? (
        <p className="text-lg">Faltan datos en tu cuenta. Pide al administrador que los complete.</p>
      ) : (
        <div className="grid gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold first-letter:uppercase">{name}</h2>
              {data.days.length > 0 && <p className="text-lg">{formatDuration(data.minutes)} en total</p>}
            </div>
            <MonthNav path="/asistencia" month={month} />
          </div>
          {data.days.length === 0 ? (
            <p>No hay registros en {name}.</p>
          ) : (
            <ul className="divide-y border-y">
              {data.days.map((day) => (
                <li key={day.date} className="grid gap-x-6 gap-y-1 px-2 py-4 sm:grid-cols-[14rem_1fr_auto]">
                  <p className="font-semibold first-letter:uppercase">{formatDay(day.date)}</p>
                  <div className="grid gap-1">
                    {day.segments.map((segment) => (
                      <p key={segment.start} className="tabular-nums">
                        {segment.end ? `${segment.start} a ${segment.end}` : `Desde las ${segment.start}`}
                      </p>
                    ))}
                    {(NOTES[day.status] || day.holiday) && (
                      <p className="text-muted-foreground">
                        {[NOTES[day.status], day.holiday && `Feriado: ${day.holiday}`].filter(Boolean).join(". ")}
                      </p>
                    )}
                    {day.description && <p className="max-w-prose break-words whitespace-pre-line">{day.description}</p>}
                  </div>
                  {day.minutes > 0 && <p className="font-medium tabular-nums sm:text-right">{formatDuration(day.minutes)}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </AppShell>
  );
}
