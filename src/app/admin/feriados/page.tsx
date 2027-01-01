import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/server/guard";
import { listHolidays } from "@/server/organization";
import { HolidayForm } from "./holiday-form";
import { RemoveHoliday } from "./remove-holiday";

export const metadata: Metadata = { title: "Feriados" };

// La fecha no tiene hora: se lee y se escribe en UTC para que no cambie de día.
const longDate = new Intl.DateTimeFormat("es-BO", { dateStyle: "full", timeZone: "UTC" });

export default async function HolidaysPage() {
  const user = await requireUser("admin");
  const holidays = await listHolidays();
  return (
    <AppShell user={user} title="Feriados">
      <div className="grid gap-10">
        {holidays.length === 0 ? (
          <p>Todavía no hay feriados. En los días que agregues no se esperará asistencia.</p>
        ) : (
          <ul className="divide-y border-y">
            {holidays.map(({ date, name }) => (
              <li key={date} className="flex items-center justify-between gap-4 px-2 py-3.5">
                <p className="min-w-0 break-words">
                  <span className="block font-semibold">{name}</span>
                  <span className="text-muted-foreground">{longDate.format(new Date(date))}</span>
                </p>
                <RemoveHoliday date={date} name={name} />
              </li>
            ))}
          </ul>
        )}
        <section className="grid gap-4">
          <h2 className="text-2xl font-semibold">Feriado nuevo</h2>
          <HolidayForm key={holidays.length} />
        </section>
      </div>
    </AppShell>
  );
}
