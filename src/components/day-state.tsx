import { CALENDAR_LABELS, type CalendarState } from "@/lib/calendar";
import { cn } from "@/lib/utils";

/** Cómo se ve cada estado. Siempre va junto a su nombre o a una leyenda. */
export const STATE_STYLES: Record<CalendarState, string> = {
  accepted: "bg-day-accepted text-on-day-accepted",
  review: "bg-day-review text-on-day-review",
  fix: "bg-day-fix text-on-day-fix",
  empty: "border-2 border-dashed border-day-empty",
  holiday: "bg-day-holiday text-on-day-holiday",
  closed: "border-2 border-day-closed bg-muted",
};

export function Swatch({ state, className }: { state: CalendarState; className?: string }) {
  return <span aria-hidden="true" className={cn("inline-block size-3.5 shrink-0 rounded-[4px]", STATE_STYLES[state], className)} />;
}

export function StateName({ state }: { state: CalendarState }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Swatch state={state} />{CALENDAR_LABELS[state]}
    </span>
  );
}
