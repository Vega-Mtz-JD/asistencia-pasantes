import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { currentMonth, shiftMonth } from "@/lib/month";
import { cn } from "@/lib/utils";

const style = cn(buttonVariants({ variant: "outline", className: "h-11 px-4" }));

/** Mes anterior y siguiente, sin pasar de `last`. */
export function MonthNav({ path, month, last = currentMonth(), scroll = true }: {
  path: string;
  month: string;
  last?: string;
  /** Si cambiar de mes vuelve al comienzo de la página. */
  scroll?: boolean;
}) {
  return (
    <nav aria-label="Meses" className="flex flex-wrap gap-2">
      <Link href={`${path}?mes=${shiftMonth(month, -1)}`} scroll={scroll} className={style}>Mes anterior</Link>
      {month < last && (
        <Link href={`${path}?mes=${shiftMonth(month, 1)}`} scroll={scroll} className={style}>Mes siguiente</Link>
      )}
    </nav>
  );
}
