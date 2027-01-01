"use client";

import { useRef, useState, useTransition } from "react";
import { FormError, TextField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { attempt } from "@/hooks/use-form-action";
import { validateProposed, type Proposed } from "@/lib/correction";
import type { ActionResult } from "@/server/action";
import type { DayRef } from "@/server/review";
import { requestCorrectionAction, respondAction, withdrawCorrectionAction } from "./actions";
import { CorrectionForm } from "./correction-form";

/** Lo que el pasante puede hacer con un día: responder una pregunta o pedir que se corrija. */
export function DayActions({ date, version, question, current, asked, canCorrect }: {
  date: string;
  /** Versión del día en pantalla, o null si no hay registro. */
  version: number | null;
  /** El día, si su supervisor preguntó por él. */
  question: DayRef | null;
  current: Proposed;
  /** La corrección que espera respuesta y todavía puede retirar. */
  asked: string | null;
  canCorrect: boolean;
}) {
  const [correcting, setCorrecting] = useState(false);
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const status = useRef<HTMLDivElement>(null);
  /** Al cancelar, el foco vuelve al botón que abrió el formulario. */
  const [returning, setReturning] = useState(false);

  const send = (action: () => Promise<ActionResult<void>>, done: string) =>
    startTransition(async () => {
      const result = await attempt(action);
      setError(result.ok ? null : result.error);
      setMessage(result.ok ? done : undefined);
      if (!result.ok) return;
      setCorrecting(false);
      setReturning(false);
      // El botón que se tocó ya no está: sin esto el foco se pierde.
      status.current?.focus();
    });

  return (
    <div className="grid gap-6">
      <div ref={status} tabIndex={-1} role="status" className={message ? "rounded-lg bg-secondary px-4 py-3" : "sr-only"}>{message}</div>
      {correcting && canCorrect ? (
        <CorrectionForm
          current={current} pending={pending} error={error}
          onCancel={() => {
            setCorrecting(false);
            setReturning(true);
            setError(null);
          }}
          onSubmit={(proposed, reason) => {
            const problem = validateProposed(proposed, current);
            if (problem) setError(problem);
            else send(() => requestCorrectionAction(date, { proposed, reason, version }), "Corrección pedida.");
          }}
        />
      ) : (
        <>
          {question && (
            <form className="grid gap-4" onSubmit={(event) => {
              event.preventDefault();
              const text = String(new FormData(event.currentTarget).get("response"));
              send(() => respondAction(question, text), "Respuesta enviada.");
            }}>
              <Button className="h-12 justify-self-start px-6 text-base" disabled={pending}
                onClick={() => send(() => respondAction(question, null), "Respuesta enviada.")}>
                Es correcto
              </Button>
              <TextField label="O explica qué pasó" name="response" rows={3} maxLength={500} />
              <Button type="submit" variant="outline" className="h-11 justify-self-start px-5" disabled={pending}>
                Responder
              </Button>
            </form>
          )}
          <FormError>{error}</FormError>
          {asked && (
            <div className="grid justify-items-start gap-2 border-t pt-5">
              <p className="text-muted-foreground">¿Te equivocaste? Retírala y podrás pedir otra.</p>
              <Button variant="outline" className="h-11 px-5" disabled={pending}
                onClick={() => send(() => withdrawCorrectionAction(asked), "Corrección retirada.")}>
                Retirar la corrección
              </Button>
            </div>
          )}
          {canCorrect && (
            <div className="grid justify-items-start gap-2 border-t pt-5">
              <p className="text-muted-foreground">¿Las horas están mal? Propón cómo debió quedar el día.</p>
              <Button variant="outline" className="h-11 px-5" disabled={pending} autoFocus={returning} onClick={() => {
                setCorrecting(true);
                setMessage(undefined);
                setError(null);
              }}>
                Corregir las horas
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
