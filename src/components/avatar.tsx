import { hueOf, initialsOf } from "@/lib/person";
import { cn } from "@/lib/utils";

const COLORS = ["#9ad7c3", "#ffb59e", "#b9c6ff", "#f3c6e8", "#cfe09a", "#a6dcef"];

/** Círculo con las iniciales. Siempre va junto al nombre escrito, por eso no se anuncia. */
export function Avatar({ id, name, className }: { id: string; name: string; className?: string }) {
  return (
    <span aria-hidden="true" style={{ background: COLORS[hueOf(id)] }}
      className={cn("grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold text-[#131a38] select-none", className)}>
      {initialsOf(name)}
    </span>
  );
}
