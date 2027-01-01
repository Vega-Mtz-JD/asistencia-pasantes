"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { locate } from "@/lib/locate";
import { describePlace } from "@/lib/location";
import { newRequestId } from "@/lib/request-id";
import { formatDay, laPazDate, laPazTime } from "@/lib/time";
import { formatDuration, KIND_LABELS, type MarkKind } from "@/lib/workday";
import type { ActionResult } from "@/server/action";
import { DescriptionForm } from "./description-form";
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

const noSubscription = () => () => {};

export function MarkPanel({ initial }: { initial: HomeState }) {
  const [home, setHome] = useState(initial);
  const [now, setNow] = useState(initial.now);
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

  // La hora es la del servidor; el celular solo aporta el tiempo transcurrido.
  useEffect(() => {
    const start = performance.now();
    const tick = () => setNow(home.now + performance.now() - start);
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [home.now]);

  useEffect(() => {
    const update = async () => {
      const asked = version.current;
      try {
        const fresh = await call<HomeState | null>();
        if (!fresh || asked !== version.current) return;
        setHome(fresh);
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
  }, []);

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

  return (
    <div className="grid gap-8">
      <div className="grid max-w-sm gap-5">
        <p className="text-8xl leading-none font-light tracking-tight tabular-nums sm:text-9xl">
          <time>{laPazTime(new Date(now))}</time>
        </p>
        <button ref={button} type="button" onClick={mark} disabled={!ready}
          // Desactivarlo del todo le quitaría el foco a quien usa teclado.
          aria-disabled={phase !== "idle"}
          className="h-16 rounded-3xl bg-white text-xl font-semibold text-[#1b2a6b] outline-none transition-transform focus-visible:ring-3 focus-visible:ring-[#ffd68a] active:scale-[0.98] disabled:opacity-80 aria-disabled:opacity-80">
          {phase === "locating" ? "Buscando tu ubicación…"
            : phase === "sending" ? "Registrando…"
            : home.next === "in" ? "Llegué" : "Me voy"}
        </button>
        {phase === "locating" && (
          <button type="button" onClick={() => {
              button.current?.focus();
              skip.current?.abort();
            }}
            className="h-11 rounded-full border border-white/60 bg-[#101a4a]/60 font-medium outline-none focus-visible:ring-3 focus-visible:ring-[#ffd68a]">
            Marcar sin ubicación
          </button>
        )}
        <Link href="/mi-qr"
          className="flex h-11 items-center justify-center rounded-full border border-white/60 bg-[#101a4a]/60 font-medium outline-none focus-visible:ring-3 focus-visible:ring-[#ffd68a]">
          Mostrar mi QR
        </Link>
        <div role="status">
          {phase === "locating" && <span className="sr-only">Buscando tu ubicación…</span>}
          {done && <Confirmation mark={done} />}
        </div>
        {error && <p role="alert" className="rounded-2xl bg-[#101a4a]/90 px-5 py-4">{error}</p>}
      </div>

      {home.questions.length > 0 && (
        <ul aria-label="Preguntas de tu supervisor" className="grid max-w-xl gap-2">
          {home.questions.slice(0, 3).map((date) => (
            <li key={date}>
              <Link href={`/asistencia/${date}`}
                className="block rounded-2xl bg-[#101a4a]/90 px-5 py-4 underline decoration-[#ffd68a] underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-[#ffd68a]">
                Tu supervisor tiene una pregunta sobre el {formatDay(date)}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {(home.marks.length > 0 || home.asksLocation) && (
        <section aria-label="Hoy" className="grid max-w-xl gap-5 rounded-3xl bg-[#101a4a]/90 p-5 sm:p-7">
          {home.marks.length > 0 && (
            <ul className="divide-y divide-white/15">
              {home.marks.map((mark, i) => (
                <li key={i} className="flex flex-wrap items-baseline gap-x-4 py-2.5 first:pt-0">
                  <span className="w-20 font-medium">{KIND_LABELS[mark.kind]}</span>
                  <span className="text-lg tabular-nums">{mark.time}</span>
                  <span className="text-white/80">{describePlace(mark)}</span>
                  {mark.verifiedBy.length > 0 && (
                    <span className="text-[#ffd68a]">verificó {mark.verifiedBy.join(", ")}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {home.marks.some((mark) => mark.kind === "out") && (
            <>
              <p>Hoy llevas {formatDuration(home.minutes)}.</p>
              <DescriptionForm key={home.date} date={home.date} description={home.description} />
            </>
          )}
          {home.asksLocation && (
            <p className="text-sm text-white/80">
              Tu ubicación se pide solo al marcar. Guardamos la distancia aproximada a la oficina, no el punto exacto.
            </p>
          )}
        </section>
      )}
    </div>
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
      className="flex items-center gap-4 rounded-2xl bg-[#101a4a]/90 px-5 py-4"
    >
      <svg viewBox="0 0 40 40" className="size-10 shrink-0" fill="none" stroke="#ffd68a" strokeWidth="2.5"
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
