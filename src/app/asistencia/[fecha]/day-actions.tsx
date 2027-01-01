"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { FormError, TextField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { attempt } from "@/hooks/use-form-action";
import { validateProposed, type Proposed } from "@/lib/correction";
import type { ActionResult } from "@/server/action";
import type { DayRef } from "@/server/review";
import { requestCorrectionAction, respondAction, withdrawCorrectionAction } from "./actions";
import { CorrectionForm } from "./correction-form";

/** Lo que el pasante puede hacer con un día: responder, llenarlo o corregirlo. */
export function DayActions({ date, version, question, current, previous, saved, description, next, asked, canCorrect, startOpen, returned }: {
  date: string;
  /** Versión del día en pantalla, o null si no hay registro. */
  version: number | null;
  /** El día, si su supervisor preguntó por él. */
  question: DayRef | null;
  current: Proposed;
  /** Lo que envió y le pidieron corregir, para no escribirlo otra vez. */
  previous: Proposed | null;
  /** Lo que dice el día hoy, para saber si cambió. */
  saved: string;
  /** Con qué empieza el formulario. */
  description: string;
  /** Otro día sin llenar, para seguir después de enviar este. */
  next: { href: string; label: string } | null;
  /** La corrección que espera respuesta y todavía puede retirar. */
  asked: string | null;
  canCorrect: boolean;
  /** Viene del calendario a llenar o corregir: el formulario ya abierto. */
  startOpen: boolean;
  /** Llenó un día vacío y se lo devolvieron: corregirlo es lo primero. */
  returned: boolean;
}) {
  const filling = current.length === 0;
  const [correcting, setCorrecting] = useState(startOpen);
  const [message, setMessage] = useState<string>();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const status = useRef<HTMLDivElement>(null);
  /** Al cancelar, el foco vuelve al botón que abrió el formulario. */
  const [returning, setReturning] = useState(false);

  const send = (action: () => Promise<ActionResult<void>>, done: string, { submitted = false } = {}) =>
    startTransition(async () => {
      const result = await attempt(action);
      setError(result.ok ? null : result.error);
      setMessage(result.ok ? done : undefined);
      if (!result.ok) return;
      setSent(submitted);
      setCorrecting(false);
      setReturning(false);
      // El botón que se tocó ya no está: sin esto el foco se pierde.
      status.current?.focus();
    });

  return (
    <div className="grid gap-6">
      <div ref={status} tabIndex={-1} role="status" className={message ? "rounded-lg bg-secondary px-4 py-3" : "sr-only"}>{message}</div>
      {sent && asked && next && (
        <Link href={next.href} className="justify-self-start font-semibold text-primary underline underline-offset-4">
          {next.label}
        </Link>
      )}
      {correcting && canCorrect ? (
        <CorrectionForm
          current={previous ?? current} filling={filling} description={description} pending={pending} error={error}
          onCancel={() => {
            setCorrecting(false);
            setReturning(true);
            setError(null);
          }}
          onSubmit={(input) => {
            const problem = validateProposed(input.proposed, current, { described: input.description.replace(/\r\n/g, "\n").trim() !== saved });
            if (problem) setError(problem);
            else send(() => requestCorrectionAction(date, { ...input, version }), "Enviado. Tu supervisor lo revisará.", { submitted: true });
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
              {!returned && (
                <Button className="h-12 justify-self-start px-6 text-base" disabled={pending}
                  onClick={() => send(() => respondAction(question, null), "Respuesta enviada.")}>
                  Es correcto
                </Button>
              )}
              <TextField label={returned ? "Si no vas a corregirlo, explica qué pasó" : "O explica qué pasó"} name="response"
                rows={3} maxLength={500} hint={returned ? "Para que sumen tus horas, corrige el día con el botón de abajo." : undefined} />
              <Button type="submit" variant="outline" className="h-11 justify-self-start px-5" disabled={pending}>
                Responder
              </Button>
            </form>
          )}
          <FormError>{error}</FormError>
          {asked && (
            <div className="grid justify-items-start gap-2 border-t pt-5">
              <p className="text-muted-foreground">¿Te equivocaste? Retíralo y podrás enviarlo otra vez.</p>
              <Button variant="outline" className="h-11 px-5" disabled={pending}
                onClick={() => send(() => withdrawCorrectionAction(asked), "Retirado.")}>
                Retirar lo que envié
              </Button>
            </div>
          )}
          {canCorrect && (
            <div className="grid justify-items-start gap-2 border-t pt-5">
              <p className="text-muted-foreground">
                {filling ? "¿Viniste ese día? Escribe tus horas y lo que hiciste." : "¿Algo está mal? Propón cómo debió quedar el día."}
              </p>
              <Button variant="outline" className="h-11 px-5" disabled={pending} autoFocus={returning} onClick={() => {
                setCorrecting(true);
                setMessage(undefined);
                setError(null);
              }}>
                {filling ? "Llenar este día" : "Corregir este día"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
