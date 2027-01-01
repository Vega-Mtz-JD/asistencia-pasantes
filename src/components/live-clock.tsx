"use client";

import { useServerClock } from "@/hooks/use-server-clock";
import { laPazTime } from "@/lib/time";
import { cn } from "@/lib/utils";

/** La hora en grande. Va detrás de la montaña. */
export function LiveClock({ now, className = "top-[13%]" }: { now: number; className?: string }) {
  return (
    <p data-on-photo="large" className={cn("absolute left-4 -ml-1 text-[32vw] leading-[0.95] font-medium tracking-[-0.05em] text-white tabular-nums [font-stretch:118%] sm:left-9 sm:text-[clamp(5.5rem,15vw,14rem)]", className)}>
      <time>{laPazTime(new Date(useServerClock(now)))}</time>
    </p>
  );
}
