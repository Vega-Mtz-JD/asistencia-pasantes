"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { NoteForm } from "@/components/note-form";
import { STATE_STYLES, StateName } from "@/components/day-state";
import { buttonVariants } from "@/components/ui/button";
import { CALENDAR_LABELS, CALENDAR_STATES, type CalendarDay } from "@/lib/calendar";
import { REVIEW_LABELS } from "@/lib/day";
import { describeHalves } from "@/lib/shift";
import { formatDay, weekdayOf } from "@/lib/time";
import { cn } from "@/lib/utils";
import { describeSegment } from "@/lib/workday";

/** Para quién es: cambia lo que se puede hacer con el día tocado. */
type Mode =
  | { kind: "own"; /** Desde cuándo puede completar días. */ since: string }
  | { kind: "team"; /** Solo para quien puede decidir. */ reviewHref?: string }
  | { kind: "general"; /** Si puede cambiar los feriados. */ editsHolidays: boolean };

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];
const firstUpper = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Un mes: cada día con su número y el color de su estado, y el detalle del que se toca. */
export function MonthCalendar({ days, notes, today, mode }: {
  days: CalendarDay[];
  /** Notas de quien mira, por fecha. Sin esto no hay notas. */
  notes?: Record<string, string>;
  today: string;
  mode: Mode;
}) {
  // La dirección guarda el día elegido, para volver a él desde otra página.
  const chosen = useSearchParams().get("dia");
  const selected = days.find((day) => day.date === chosen)
    ?? days.find((day) => day.date === today)
    ?? (mode.kind === "own" ? days.find((day) => day.state === "fix" || day.state === "empty") : undefined)
    ?? days[0];

  const choose = (date: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("mes", date.slice(0, 7));
    url.searchParams.set("dia", date);
    window.history.replaceState(null, "", url);
  };
  const shown = CALENDAR_STATES.filter((state) => mode.kind !== "general" || state === "holiday");

  return (
    <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
      <div className="grid content-start gap-4">
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {WEEKDAYS.map((name, i) => (
            <span key={i} aria-hidden="true" className="pb-1 text-center text-sm text-muted-foreground">{name}</span>
          ))}
          {days.map(({ date, state, holiday }, i) => (
            <button key={date} type="button" aria-pressed={date === selected.date}
              aria-current={date === today ? "date" : undefined}
              aria-label={[
                formatDay(date), date === today && "hoy", state && CALENDAR_LABELS[state],
                holiday && state !== "holiday" && "feriado", notes?.[date] && "con nota",
              ].filter(Boolean).join(", ")}
              style={i === 0 ? { gridColumnStart: weekdayOf(date) } : undefined}
              onClick={() => choose(date)}
              className={cn(
                "relative h-11 rounded-lg font-medium tabular-nums outline-offset-2 hover:outline-2 hover:outline-input focus-visible:outline-3 focus-visible:outline-ring sm:h-13",
                state ? STATE_STYLES[state] : "text-muted-foreground",
                date === today && "ring-2 ring-primary ring-offset-2 ring-offset-card",
                date === selected.date && "outline-3 outline-foreground hover:outline-3 hover:outline-foreground",
              )}>
              {Number(date.slice(8))}
              {notes?.[date] && (
                <span aria-hidden="true" className="absolute bottom-1 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-current" />
              )}
            </button>
          ))}
        </div>
        <ul aria-label="Qué significa cada color" className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {shown.map((state) => <li key={state}><StateName state={state} /></li>)}
          {notes && (
            <li className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />Con nota
            </li>
          )}
        </ul>
      </div>
      <DayDetail key={selected.date} day={selected} today={today} mode={mode} note={notes && (notes[selected.date] ?? "")} />
    </div>
  );
}

function DayDetail({ day, today, mode, note }: { day: CalendarDay; today: string; mode: Mode; note?: string }) {
  const { date, state } = day;
  return (
    <section aria-label="Día elegido" className="grid content-start gap-3 border-t pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
      <div>
        <h3 className="text-xl font-semibold">{firstUpper(formatDay(date))}</h3>
        {(state || date === today) && (
          <p className="mt-1 text-muted-foreground">
            {state ? <StateName state={state} /> : "Hoy"}{state === "closed" && `: ${REVIEW_LABELS[day.status].toLowerCase()}`}
          </p>
        )}
      </div>
      {day.holiday && <p>Feriado: {day.holiday}</p>}
      {day.segments.length > 0 && <p className="text-lg tabular-nums">{day.segments.map(describeSegment).join(", ")}</p>}
      {day.halfDays ? <p>Suma {describeHalves(day.halfDays)}.</p>
        : state === "review" && day.suggested && <p>Sumará {describeHalves(day.suggested)} si se acepta.</p>}
      {day.filledLater && <p className="text-muted-foreground">Llenado después</p>}
      {state === "fix" && (
        <p className="break-words whitespace-pre-line">
          {day.comment ? <><span className="text-muted-foreground">Qué corregir: </span>{day.comment}</> : "Falta la hora de salida."}
        </p>
      )}
      {day.description && <p className="break-words whitespace-pre-line">{day.description}</p>}
      <DayLink day={day} today={today} mode={mode} />
      {note !== undefined && <NoteForm date={date} text={note} />}
    </section>
  );
}

/** Lo que se puede hacer con ese día, si hay algo. */
function DayLink({ day: { date, state }, today, mode }: { day: CalendarDay; today: string; mode: Mode }) {
  const link = (href: string, label: string, main = false) => (
    <Link href={href} className={cn(buttonVariants({ variant: main ? "default" : "outline" }), "h-11 justify-self-start px-5 text-base")}>
      {label}
    </Link>
  );
  if (mode.kind === "own") {
    if (date < mode.since || date >= today) return null;
    const page = `/asistencia/${date}`;
    if (state === "empty") return link(`${page}?editar`, "Llenar este día", true);
    if (state === "fix") return link(page, "Corregir este día", true);
    return link(page, state && state !== "holiday" ? "Ver este día" : "¿Viniste? Llenar este día");
  }
  if (mode.kind === "team")
    return mode.reviewHref && (state === "review" || state === "fix" || state === "empty") && date < today
      ? link(mode.reviewHref, "Revisar", true) : null;
  return mode.editsHolidays ? link("/admin/feriados", "Cambiar feriados") : null;
}
