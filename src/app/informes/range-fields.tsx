import Link from "next/link";
import { Field } from "@/components/form";
import { buttonVariants } from "@/components/ui/button";
import { monthName, shiftMonth } from "@/lib/month";
import { addDays, laPazDate } from "@/lib/time";
import { cn } from "@/lib/utils";

export const linkStyle = "font-semibold text-primary underline underline-offset-4";

/** Desde y hasta. El informe llega hasta ayer. */
export function RangeFields({ from, to }: { from: string; to: string }) {
  const yesterday = addDays(laPazDate(new Date()), -1);
  return (
    <>
      <Field label="Desde" name="desde" type="date" defaultValue={from} max={yesterday} />
      <Field label="Hasta" name="hasta" type="date" defaultValue={to} max={yesterday} />
    </>
  );
}

/** Las dos descargas del informe que está en pantalla. */
export function Downloads({ query }: { query: string }) {
  const style = cn(buttonVariants({ variant: "outline", className: "h-11 px-4" }));
  return (
    <div className="flex flex-wrap gap-2">
      <a href={`/informes/descargar?formato=pdf&${query}`} className={style}>Descargar PDF</a>
      <a href={`/informes/descargar?formato=xlsx&${query}`} className={style}>Descargar Excel</a>
    </div>
  );
}

/** Atajos al mes de ayer y al anterior. Con su nombre, porque el día 1 "este mes" estaría vacío. */
export function MonthLinks({ href }: { href: (range: { from: string; to: string }) => string }) {
  const yesterday = addDays(laPazDate(new Date()), -1);
  const current = yesterday.slice(0, 7);
  const months = [
    { month: current, to: yesterday },
    { month: shiftMonth(current, -1), to: addDays(`${current}-01`, -1) },
  ];
  return (
    <nav aria-label="Meses" className="flex flex-wrap gap-x-6 gap-y-2">
      {months.map(({ month, to }) => (
        <Link key={month} href={href({ from: `${month}-01`, to })} className={`${linkStyle} py-1`}>{monthName(month)}</Link>
      ))}
    </nav>
  );
}
