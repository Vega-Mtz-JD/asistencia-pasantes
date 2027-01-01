"use client";

import { useRef, useState, useTransition } from "react";
import { acceptAllAction, decideAction, decideCorrectionAction } from "@/app/revision/actions";
import { DayFacts, LastReview, PendingCorrection } from "@/components/day-facts";
import { FormError, SelectField, TextField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { attempt } from "@/hooks/use-form-action";
import {
  allowedDecisions, awaitsCorrection, canAcceptAll, DECISION_LABELS, isClosed, REASON_LABELS, REASONS,
  REVIEW_LABELS, type Decision, type Reason,
} from "@/lib/day";
import { describeHalves, HALVES, SHIFT_LABELS, type Halves } from "@/lib/shift";
import { monthName } from "@/lib/month";
import { formatDay } from "@/lib/time";
import type { ActionResult } from "@/server/action";
import type { ReviewDay } from "@/server/review";

/** Lo que la persona está por confirmar. Solo una cosa a la vez. */
type Draft = { kind: "accept-all" } | { kind: "observe" } | { kind: "reopen" | "reject"; id: string };

/** Lleva el foco a algo recién aparecido. Fuera del componente para que corra una sola vez. */
const focusOnMount = (element: HTMLElement | null) => element?.focus();

const keyOf = (day: ReviewDay) => `${day.id}:${day.version}`;
const choices = (day: ReviewDay) =>
  awaitsCorrection(day) ? [] : allowedDecisions(day.status, { hasMarks: day.marks.length > 0 });
const plural = (count: number, one: string, many: string) => (count === 1 ? one : `${count} ${many}`);

const DONE: Record<Decision, string> = {
  accept: "Aceptado.", observe: "Observación enviada.", absent: "Guardado: no vino.",
  justify: "Guardado: justificado.", reopen: "Día reabierto.",
};

export function ReviewPanel({ internId, days, reviewedThrough, month }: {
  internId: string;
  days: ReviewDay[];
  reviewedThrough: string | null;
  /** Si se ve un mes completo, con los días cerrados. */
  month?: string;
}) {
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  /** Jornada elegida para un día, cuando no es la sugerida o se pidió cambiarla. */
  const [shifts, setShifts] = useState<Map<string, Halves>>(new Map());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);

  // Un día que cambió deja de estar elegido: su versión ya es otra.
  const selected = days.filter((day) => chosen.has(keyOf(day)));
  /** Un día normal al que se le cambia la jornada se decide aparte. */
  const isClear = (day: ReviewDay) => canAcceptAll(day) && !shifts.has(keyOf(day));
  const clear = days.filter(isClear);
  const shiftOf = (day: ReviewDay) => shifts.get(keyOf(day)) ?? day.suggested;
  const common = selected.length
    ? choices(selected[0]).filter((decision) => selected.every((day) => choices(day).includes(decision)))
    : [];

  const chosenText = useRef<HTMLParagraphElement>(null);
  /** Sin mover la pantalla: el foco queda junto a lo que se estaba haciendo. */
  const focusOn = (element: HTMLElement | null) => element?.focus({ preventScroll: true });

  const open = (next: Draft | null) => {
    setDraft(next);
    setError(undefined);
    setMessage(undefined);
  };

  function send<T>(action: () => Promise<ActionResult<T>>, done: (data: T) => { message?: string; error?: string }) {
    startTransition(async () => {
      const result = await attempt(action);
      if (!result.ok) {
        setMessage(undefined);
        setError(result.error);
        return;
      }
      const outcome = done(result.data);
      setMessage(outcome.message);
      setError(outcome.error);
      setDraft(null);
      setChosen(new Set());
      setShifts(new Map());
      // El botón que se tocó ya no está: sin esto el foco se pierde.
      heading.current?.focus();
    });
  }

  const choose = (targets: ReviewDay[], decision: Decision, input: { reason?: Reason; comment?: string } = {}) =>
    send(
      () => decideAction(internId, targets.map((day) => ({
        id: day.id, version: day.version, ...(decision === "accept" && { halfDays: shiftOf(day) }),
      })), { decision, ...input }),
      () => ({ message: DONE[decision] }),
    );

  const acceptClear = () =>
    send(
      () => acceptAllAction(internId, clear.map(({ id, version }) => ({ id, version }))),
      ({ accepted, changed }) => {
        const text = accepted > 0 ? plural(accepted, "1 día aceptado.", "días aceptados.") : "";
        if (!changed) return { message: text };
        const warning = changed === 1
          ? "Un día cambió mientras lo revisabas: míralo de nuevo."
          : `${changed} días cambiaron mientras los revisabas: míralos de nuevo.`;
        return { error: `${text} ${warning}`.trim() };
      },
    );

  const resolve = (correctionId: string, accept: boolean, comment?: string) =>
    send(
      () => decideCorrectionAction(correctionId, { accept, comment }),
      () => ({ message: accept ? "Corrección aceptada." : "Corrección rechazada." }),
    );

  const start = (day: ReviewDay, decision: Decision) => {
    if (decision === "observe") {
      setChosen(new Set([keyOf(day)]));
      open({ kind: "observe" });
    } else if (decision === "reopen") open({ kind: "reopen", id: day.id });
    else choose([day], decision);
  };

  const observing = draft?.kind === "observe" && selected.length > 0;
  // Si otra persona ya resolvió ese día, su formulario se cierra y el error sube.
  const commenting = days.find((day) => draft && "id" in draft && draft.id === day.id
    && (draft.kind === "reject" ? awaitsCorrection(day) : isClosed(day.status)));
  /** El error va junto al formulario abierto; si no hay, arriba. */
  const inForm = observing || commenting !== undefined;

  return (
    <section className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none first-letter:uppercase">
          {month ? monthName(month) : "Por revisar"}
        </h2>
        {clear.length > 0 && draft?.kind !== "accept-all" && (
          <Button className="h-11 px-5 text-base" disabled={pending} onClick={() => open({ kind: "accept-all" })}>
            Aceptar todo
          </Button>
        )}
      </div>

      {draft?.kind === "accept-all" && clear.length > 0 && (
        <div className="grid gap-3 rounded-lg bg-secondary px-5 py-4">
          <p ref={focusOnMount} tabIndex={-1} className="text-lg outline-none">{clear.length === 1 ? "Se aceptará 1 día." : `Se aceptarán ${clear.length} días.`}</p>
          {days.some((day) => !isClosed(day.status) && !isClear(day)) && (
            <p className="text-muted-foreground">Los días distintos a su horario, sin registro, sin salida o con preguntas quedan para decidir aparte.</p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button className="h-11 px-5" disabled={pending} onClick={acceptClear}>
              {pending ? "Aceptando…" : "Sí, aceptar"}
            </Button>
            <Button variant="outline" className="h-11 px-5" disabled={pending} onClick={() => {
              focusOn(heading.current);
              open(null);
            }}>Cancelar</Button>
          </div>
        </div>
      )}

      <div role="status" className={message ? "rounded-lg bg-secondary px-4 py-3" : "sr-only"}>{message}</div>
      {!inForm && <FormError>{error}</FormError>}

      {days.length === 0 ? (
        <p className="text-lg">
          {month ? `No hay días en ${monthName(month)}.`
            : reviewedThrough ? `Todo revisado hasta el ${formatDay(reviewedThrough)}.`
            : "Todavía no hay días para revisar."}
        </p>
      ) : (
        <ul className="divide-y border-y">
          {days.map((day) => {
            const name = formatDay(day.date);
            const options = choices(day);
            const correction = awaitsCorrection(day) ? day.correction : null;
            return (
              <li key={day.id} className="grid gap-4 py-5">
                <div className="flex items-start gap-3">
                  {options.length > 0 && !isClosed(day.status) ? (
                    // El área para tocar es mayor que el cuadro.
                    <label className="-m-2.5 cursor-pointer p-2.5">
                      <input type="checkbox" aria-label={`Elegir ${name}`} className="mt-1 size-5 accent-primary"
                        checked={chosen.has(keyOf(day))} disabled={pending}
                        onChange={(event) => {
                          const next = new Set(chosen);
                          if (event.target.checked) next.add(keyOf(day));
                          else next.delete(keyOf(day));
                          setChosen(next);
                          setMessage(undefined);
                        }} />
                    </label>
                  ) : <span className="w-5 shrink-0" />}
                  <div className="grid min-w-0 flex-1 gap-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <h3 id={`dia-${day.id}`} tabIndex={-1} className="font-semibold outline-none first-letter:uppercase">{name}</h3>
                      {(month || day.status !== "pending") && (
                        <span className="text-muted-foreground">{REVIEW_LABELS[day.status]}</span>
                      )}
                    </div>
                    <DayFacts day={day} />
                    {day.halfDays && <p className="text-muted-foreground">Suma {describeHalves(day.halfDays)}.</p>}
                    <LastReview day={day} />
                    <PendingCorrection day={day} title="Pide corregir este día" />
                    {options.includes("accept") && day.suggested && (isClear(day) ? (
                      <p className="flex flex-wrap items-center gap-x-3 text-muted-foreground">
                        Suma {describeHalves(day.suggested)}.
                        <button type="button" disabled={pending} aria-label={`Cambiar la jornada, ${name}`}
                          className="-m-2 rounded p-2 font-semibold text-primary underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                          onClick={() => setShifts(new Map(shifts).set(keyOf(day), day.suggested!))}>
                          Cambiar
                        </button>
                      </p>
                    ) : (
                      <ShiftPicker name={name} day={day} value={shiftOf(day)!} disabled={pending}
                        onChange={(halves) => setShifts(new Map(shifts).set(keyOf(day), halves))} />
                    ))}
                    {draft && day === commenting ? (
                      <CommentForm
                        label={draft.kind === "reopen" ? "¿Por qué lo reabres?" : "Comentario (opcional)"}
                        submit={draft.kind === "reopen" ? "Reabrir día" : "Rechazar corrección"}
                        pending={pending} error={error} onCancel={() => {
                          focusOn(document.getElementById(`dia-${day.id}`));
                          open(null);
                        }}
                        onSubmit={(comment) =>
                          draft.kind === "reopen" ? choose([day], "reopen", { comment })
                            : correction && resolve(correction.id, false, comment)}
                      />
                    ) : (
                      <div className="flex flex-wrap gap-2 empty:hidden">
                        {correction && (
                          <>
                            <Button className="h-11 px-4" disabled={pending} aria-label={`Aceptar corrección, ${name}`}
                              onClick={() => resolve(correction.id, true)}>
                              Aceptar corrección
                            </Button>
                            <Button variant="outline" className="h-11 px-4" disabled={pending} aria-label={`Rechazar, ${name}`}
                              onClick={() => open({ kind: "reject", id: day.id })}>
                              Rechazar
                            </Button>
                          </>
                        )}
                        {/* Un día claro se cierra con "Aceptar todo" o eligiéndolo: sin botones repetidos. */}
                        {!isClear(day) && options.map((decision) => (
                          <Button key={decision} variant="outline" className="h-11 px-4" disabled={pending}
                            aria-label={`${DECISION_LABELS[decision]}, ${name}`} onClick={() => start(day, decision)}>
                            {DECISION_LABELS[decision]}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {selected.length > 0 && (
        <div className="sticky bottom-0 z-10 -mx-5 grid gap-4 border-t bg-card px-5 py-4 sm:mx-0 sm:rounded-t-lg sm:border-x">
          <p ref={chosenText} tabIndex={-1} className="font-medium outline-none">{plural(selected.length, "1 día elegido", "días elegidos")}</p>
          {observing ? (
            <form className="grid gap-4" onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const reason = String(data.get("reason"));
              choose(selected, "observe", {
                reason: reason ? (reason as Reason) : undefined, comment: String(data.get("comment")),
              });
            }}>
              <SelectField label="Motivo" name="reason" defaultValue="" autoFocus>
                <option value="">Elige uno</option>
                {REASONS.map((reason) => <option key={reason} value={reason}>{REASON_LABELS[reason]}</option>)}
              </SelectField>
              <TextField label="Comentario (opcional)" name="comment" rows={2} maxLength={500} />
              <FormError>{error}</FormError>
              <div className="flex flex-wrap gap-3">
                <Button type="submit" className="h-11 px-5" disabled={pending}>
                  {pending ? "Enviando…" : "Enviar observación"}
                </Button>
                <Button variant="outline" className="h-11 px-5" disabled={pending} onClick={() => {
                  focusOn(chosenText.current);
                  open(null);
                }}>Cancelar</Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              {common.map((decision) => (
                <Button key={decision} variant="outline" className="h-11 px-4" disabled={pending}
                  onClick={() => (decision === "observe" ? open({ kind: "observe" }) : choose(selected, decision))}>
                  {DECISION_LABELS[decision]}
                </Button>
              ))}
              {common.length === 0 && <p>Estos días no admiten una misma opción. Elige menos.</p>}
              <Button variant="ghost" className="h-11 px-4" disabled={pending} onClick={() => {
                focusOn(heading.current);
                setChosen(new Set());
              }}>
                Quitar selección
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/** Cuánto suma un día en la planilla. Viene marcada la sugerencia. */
function ShiftPicker({ name, day, value, disabled, onChange }: {
  name: string;
  day: ReviewDay;
  value: Halves;
  disabled: boolean;
  onChange: (halves: Halves) => void;
}) {
  return (
    <fieldset disabled={disabled} className="grid gap-2">
      <legend className="sr-only">Cuánto suma el {name}</legend>
      <p className="text-muted-foreground">
        {!day.complete ? "Falta la salida." : day.usual ? "Como su horario." : "Distinto a su horario."} Sugerencia: {describeHalves(day.suggested!)}.
      </p>
      <div className="flex flex-wrap gap-2">
        {HALVES.map((halves) => (
          <label key={halves} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 has-checked:border-primary has-checked:bg-secondary has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
            <input type="radio" name={`jornada-${day.id}`} checked={value === halves} className="size-4 accent-primary"
              onChange={() => onChange(halves)} />
            {SHIFT_LABELS[halves]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CommentForm({ label, submit, pending, error, onSubmit, onCancel }: {
  label: string;
  submit: string;
  pending: boolean;
  error?: string;
  onSubmit: (comment: string) => void;
  onCancel: () => void;
}) {
  return (
    <form className="grid gap-3" onSubmit={(event) => {
      event.preventDefault();
      onSubmit(String(new FormData(event.currentTarget).get("comment")));
    }}>
      <TextField label={label} name="comment" rows={2} maxLength={500} autoFocus />
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" className="h-11 px-5" disabled={pending}>{submit}</Button>
        <Button variant="outline" className="h-11 px-5" disabled={pending} onClick={onCancel}>Cancelar</Button>
      </div>
    </form>
  );
}
