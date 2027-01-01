"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { useServerClock } from "@/hooks/use-server-clock";
import { locate } from "@/lib/locate";
import { describePlace } from "@/lib/location";
import { newRequestId } from "@/lib/request-id";
import type { Weather } from "@/lib/scene";
import { shiftProgress } from "@/lib/shift-progress";
import { laPazDate, laPazTime } from "@/lib/time";
import { formatDuration, KIND_LABELS, minutesOf, type MarkKind } from "@/lib/workday";
import type { ActionResult } from "@/server/action";
import { DescriptionForm } from "./description-form";
import { InternHero } from "./intern-hero";
import type { HomeState, ShownMark } from "./home-state";

const LOST = "No pudimos confirmar tu marca. Toca de nuevo: no se duplicará.";

const URL = "/api/marcas";
const PATIENCE = 15_000;

/** Llama a la ruta de marcas. Lanza si no llega una respuesta útil. */
async function call<T>(init?: RequestInit): Promise<T> {
  const response = await fetch(URL, { ...init, cache: "no-store", signal: AbortSignal.timeout(PATIENCE) });
  if (response.status === 401) {
    // El servidor decide adónde: ingresar, cambiar la clave u otro inicio.
    // Carga completa a propósito: descarta lo que quede de la sesión anterior.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/inicio");
    return new Promise(() => {});
  }
  if (!response.ok) throw new Error(`${URL}: ${response.status}`);
  return response.json() as Promise<T>;
}

const SECOND =
  "flex h-11 items-center justify-center rounded-lg border border-white/60 bg-[#101a4a]/70 font-medium outline-none hover:bg-[#101a4a] focus-visible:ring-3 focus-visible:ring-sun";

const noSubscription = () => () => {};

/** Minutos de hoy, contando el tramo que sigue abierto. */
function minutesWorked({ minutes, marks, next, date }: HomeState, now: Date): number {
  const last = marks.at(-1);
  // Pasada la medianoche, la hora ya no es la de ese día.
  if (!last || next === "in" || laPazDate(now) !== date) return minutes;
  return minutes + Math.max(0, minutesOf(laPazTime(now)) - minutesOf(last.time));
}

/** El encabezado del pasante con su botón para marcar, y debajo lo que marcó hoy. */
export function MarkPanel({ initial, name, weather, notice }: {
  initial: HomeState;
  name: string;
  weather: Weather;
  notice: React.ReactNode;
}) {
  const router = useRouter();
  const [home, setHome] = useState(initial);
  const now = useServerClock(home.now);
  /** Los días por corregir que ya muestra la página. */
  const questions = useRef(initial.questions.join());
  const [phase, setPhase] = useState<"idle" | "locating" | "sending">("idle");
  // Falso hasta que carga el código: antes de eso el botón no haría nada.
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const [done, setDone] = useState<ShownMark>();
  const [error, setError] = useState<string>();
  const busy = useRef(false);
  /** Sube con cada marca, para descartar datos pedidos antes de ella. */
  const version = useRef(0);
  const skip = useRef<AbortController>(null);
  const button = useRef<HTMLButtonElement>(null);
  /** Marca enviada sin respuesta: se reintenta con el mismo identificador. */
  const unconfirmed = useRef<{ kind: MarkKind; date: string; requestId: string }>(null);

  useEffect(() => {
    const update = async () => {
      const asked = version.current;
      try {
        const fresh = await call<HomeState | null>();
        if (!fresh || asked !== version.current) return;
        setHome(fresh);
        if (fresh.questions.join() !== questions.current) {
          questions.current = fresh.questions.join();
          router.refresh();
        }
        // La marca que quedó en duda sí había llegado: se confirma sin que toque de nuevo.
        const arrived = fresh.marks.find((mark) => mark.requestId === unconfirmed.current?.requestId);
        if (!arrived) return;
        unconfirmed.current = null;
        setError(undefined);
        setDone(arrived);
      } catch {
        // Sin internet queda lo último que se vio.
      }
    };
    const onVisible = () => {
      if (!document.hidden) void update();
    };
    document.addEventListener("visibilitychange", onVisible);
    // "Atrás" puede mostrar una copia guardada de la página.
    void update();
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  async function mark() {
    if (busy.current) return;
    busy.current = true;
    version.current += 1;
    setError(undefined);
    setDone(undefined);
    const { next: kind, asksLocation } = home;
    try {
      const date = laPazDate(new Date(now));
      const last = unconfirmed.current;
      const same = last?.kind === kind && last.date === date;
      const { requestId } = (unconfirmed.current = same
        ? last : { kind, date, requestId: newRequestId() });
      skip.current = new AbortController();
      if (asksLocation) setPhase("locating");
      const position = asksLocation ? await locate(navigator, skip.current.signal) : null;
      setPhase("sending");
      const reply = await call<{ result: ActionResult<ShownMark>; home: HomeState | null }>({
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, requestId, position }),
      });
      unconfirmed.current = null;
      version.current += 1;
      if (reply.home) setHome(reply.home);
      if (reply.result.ok) {
        setDone(reply.result.data);
        // El segundo golpe de un toque doble no cuenta como otra marca.
        setPhase("idle");
        await new Promise((resolve) => setTimeout(resolve, 600));
      } else setError(reply.result.error);
    } catch {
      version.current += 1;
      setError(LOST);
    } finally {
      setPhase("idle");
      busy.current = false;
    }
  }

  const last = home.marks.at(-1);
  const worked = minutesWorked(home, new Date(now));
  const progress = shiftProgress(home.schedule, worked);
  return (
    <>
      <InternHero name={name} now={home.now} weather={weather}>
        <div className="grid items-end gap-x-10 gap-y-3.5 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="grid max-w-xl gap-3.5">
            {notice}
            <div role="status">
              {phase === "locating" && <span className="sr-only">Buscando tu ubicación…</span>}
              {done && <Confirmation mark={done} />}
            </div>
            {error && <p role="alert" className="rounded-lg bg-[#101a4a]/90 px-5 py-4">{error}</p>}
            {last && (
              <div className="grid gap-2 max-xl:rounded-lg max-xl:bg-[#0b1130]/70 max-xl:px-4 max-xl:py-3">
                <p data-on-photo="" className="flex flex-wrap justify-between gap-x-4">
                  <strong className="font-semibold">{last.kind === "in" ? "Llegaste" : "Saliste"} a las {last.time}</strong>
                  <span className="tabular-nums">{progress ? progress.label : `Hoy llevas ${formatDuration(worked)}`}</span>
                </p>
                {progress && (
                  <>
                    <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-white/35">
                      <div className="grow-in h-full rounded-full bg-white" style={{ width: `${progress.percent}%` }} />
                    </div>
                    <p data-on-photo="" aria-hidden="true" className="flex justify-between text-sm tabular-nums">
                      <span>{home.schedule[0].startTime}</span><span>{home.schedule.at(-1)!.endTime}</span>
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="grid gap-3">
            <Button ref={button} type="button" variant="sun" onClick={mark} disabled={!ready}
              // Desactivarlo del todo le quitaría el foco a quien usa teclado.
              aria-disabled={phase !== "idle"}
              className="h-15 w-full text-xl font-semibold aria-disabled:opacity-85">
              {phase === "locating" ? "Buscando tu ubicación…"
                : phase === "sending" ? "Registrando…"
                : home.next === "in" ? "Llegué" : "Me voy"}
            </Button>
            {phase === "locating" ? (
              <button type="button" className={SECOND} onClick={() => {
                button.current?.focus();
                skip.current?.abort();
              }}>
                Marcar sin ubicación
              </button>
            ) : <Link href="/mi-qr" className={SECOND}>Mostrar mi QR</Link>}
          </div>
        </div>
      </InternHero>

      {(home.marks.length > 0 || home.asksLocation) && (
        <section aria-label="Hoy" className="grid gap-5 border-b px-5 py-6 sm:px-10">
          {home.marks.length > 0 && (
            <ul className="flex flex-wrap gap-x-10 gap-y-2">
              {home.marks.map((mark, i) => (
                <li key={i} className="flex flex-wrap items-baseline gap-x-2.5">
                  <span className="font-semibold">{KIND_LABELS[mark.kind]}</span>
                  <span className="tabular-nums">{mark.time}</span>
                  <span className="text-muted-foreground">{describePlace(mark)}</span>
                  {mark.verifiedBy.length > 0 && <span>verificó {mark.verifiedBy.join(", ")}</span>}
                </li>
              ))}
            </ul>
          )}
          {home.marks.some((mark) => mark.kind === "out") && (
            <div className="max-w-xl">
              <DescriptionForm key={home.date} date={home.date} description={home.description} />
            </div>
          )}
          {home.asksLocation && (
            <p className="max-w-prose text-sm text-muted-foreground">
              Tu ubicación se pide solo al marcar. Guardamos la distancia aproximada a la oficina, no el punto exacto.
            </p>
          )}
        </section>
      )}
    </>
  );
}

function Confirmation({ mark }: { mark: ShownMark }) {
  const still = useReducedMotion();
  const place = describePlace(mark);
  return (
    <motion.div
      initial={{ opacity: 0, y: still ? 0 : 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 320, damping: 26 }}
      className="flex items-center gap-4 rounded-lg bg-[#101a4a]/90 px-4 py-3"
    >
      <svg viewBox="0 0 40 40" className="size-9 shrink-0 stroke-sun" fill="none" strokeWidth="2.5"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {["M20 3a17 17 0 1 1 0 34a17 17 0 1 1 0-34", "M12.5 20.5l5.2 5.2L28 15"].map((d, i) => (
          <motion.path key={d} d={d} initial={{ pathLength: still ? 1 : 0 }} animate={{ pathLength: 1 }}
            transition={{ duration: 0.45, delay: i * 0.25, ease: "easeOut" }} />
        ))}
      </svg>
      <p className="text-lg">
        {KIND_LABELS[mark.kind]} registrada a las {mark.time}{place && `, ${place}`}.
      </p>
    </motion.div>
  );
}
