import { LiveClock } from "@/components/live-clock";
import { Mountain } from "@/components/mountain";
import type { Weather } from "@/lib/scene";
import { laPazHour } from "@/lib/time";

/** El encabezado del pasante: saludo arriba, la hora detrás del Illimani y abajo lo que puede hacer. */
export function InternHero({ name, now, weather, children }: {
  name: string;
  /** Hora del servidor en milisegundos. */
  now: number;
  weather: Weather;
  children: React.ReactNode;
}) {
  return (
    <header className="relative isolate flex min-h-[35rem] flex-col overflow-hidden px-5 pt-5 pb-5 text-white sm:px-10 sm:pt-8 sm:pb-9 lg:min-h-[clamp(37.5rem,74vh,45rem)]">
      <Mountain place="home" hour={laPazHour(new Date(now))} weather={weather}>
        <LiveClock now={now} className="top-16 sm:top-20" />
      </Mountain>
      <h1 id="saludo" data-on-photo="" tabIndex={-1} className="w-fit max-w-full text-2xl font-semibold break-words outline-none sm:text-3xl">
        Hola, {name.split(" ")[0]}
      </h1>
      {/* El lugar de la hora, que está detrás. */}
      <div aria-hidden="true" className="min-h-[36vw] flex-1 sm:min-h-[clamp(6rem,17vw,15rem)]" />
      {children}
    </header>
  );
}
