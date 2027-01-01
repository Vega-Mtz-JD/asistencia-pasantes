import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { currentMonth, shiftMonth } from "@/lib/month";
import { cn } from "@/lib/utils";

const style = cn(buttonVariants({ variant: "outline", className: "h-11 px-4" }));

/** Mes anterior y siguiente. El actual es el último. */
export function MonthNav({ path, month }: { path: string; month: string }) {
  return (
    <nav aria-label="Meses" className="flex flex-wrap gap-2">
      <Link href={`${path}?mes=${shiftMonth(month, -1)}`} className={style}>Mes anterior</Link>
      {month < currentMonth() && (
        <Link href={`${path}?mes=${shiftMonth(month, 1)}`} className={style}>Mes siguiente</Link>
      )}
    </nav>
  );
}
