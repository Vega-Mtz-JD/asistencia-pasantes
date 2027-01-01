import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { buttonVariants } from "@/components/ui/button";
import { laPazDate } from "@/lib/time";
import { formatDuration, type Day } from "@/lib/workday";
import { getMonth } from "@/server/attendance";
import { requireUser } from "@/server/guard";

export const metadata: Metadata = { title: "Mi asistencia" };

// Las fechas no tienen hora: se escriben en UTC para que no cambien de día.
const monthName = new Intl.DateTimeFormat("es-BO", { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

const MONTH = /^20\d\d-(0[1-9]|1[0-2])$/;
const shift = (month: string, by: number) => {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
};

const NOTES: Partial<Record<Day["status"], string>> = {
  working: "En curso",
  "missing-exit": "Sin salida",
  "no-record": "Sin registro",
};

export default async function AttendancePage({ searchParams }: PageProps<"/asistencia">) {
  const user = await requireUser("intern");
  const { mes } = await searchParams;
  const current = laPazDate(new Date()).slice(0, 7);
  const month = typeof mes === "string" && MONTH.test(mes) && mes < current ? mes : current;
  const data = await getMonth(user.id, month);
  const name = monthName.format(new Date(`${month}-01`));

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
            <nav aria-label="Meses" className="flex flex-wrap gap-2">
              <Link href={`/asistencia?mes=${shift(month, -1)}`} className={buttonVariants({ variant: "outline", className: "h-11 px-4" })}>
                Mes anterior
              </Link>
              {month < current && (
                <Link href={`/asistencia?mes=${shift(month, 1)}`} className={buttonVariants({ variant: "outline", className: "h-11 px-4" })}>
                  Mes siguiente
                </Link>
              )}
            </nav>
          </div>
          {data.days.length === 0 ? (
            <p>No hay registros en {name}.</p>
          ) : (
            <ul className="divide-y border-y">
              {data.days.map((day) => (
                <li key={day.date} className="grid gap-x-6 gap-y-1 px-2 py-4 sm:grid-cols-[14rem_1fr_auto]">
                  <p className="font-semibold first-letter:uppercase">{dayName.format(new Date(day.date))}</p>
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
