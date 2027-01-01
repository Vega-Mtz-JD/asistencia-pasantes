"use client";

import { useState, useTransition } from "react";
import { FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
import { attempt } from "@/hooks/use-form-action";
import type { ActionResult } from "@/server/action";
import { resetPasswordAction, setActiveAction } from "../actions";
import { TemporaryPassword } from "../temporary-password";

type Step = "deactivate" | "reset" | null;

const QUESTIONS = {
  deactivate: {
    text: "No podrá ingresar y se cerrarán sus sesiones. Sus registros se conservan.",
    confirm: "Sí, desactivar",
  },
  reset: {
    text: "Su contraseña actual dejará de servir y se cerrarán sus sesiones.",
    confirm: "Sí, restablecer",
  },
};

export function AccountActions({ userId, active }: { userId: string; active: boolean }) {
  const [step, setStep] = useState<Step>(null);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const perform = <T,>(action: () => Promise<ActionResult<T>>, done?: (data: T) => void) =>
    startTransition(async () => {
      const result = await attempt(action);
      setStep(null);
      setError(result.ok ? null : result.error);
      if (result.ok) done?.(result.data);
    });

  return (
    <section className="grid gap-4">
      <h2 className="text-2xl font-semibold">Acceso</h2>
      {password && <TemporaryPassword key={password} value={password} />}
      <FormError>{error}</FormError>
      {step ? (
        <div className="grid gap-3">
          <p>{QUESTIONS[step].text}</p>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="destructive" className="h-11 px-5" disabled={pending}
              onClick={() =>
                step === "deactivate"
                  ? perform(() => setActiveAction(userId, false))
                  : perform(() => resetPasswordAction(userId), (data) => setPassword(data.temporaryPassword))
              }
            >
              {QUESTIONS[step].confirm}
            </Button>
            <Button variant="outline" className="h-11 px-5" disabled={pending} onClick={() => setStep(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" className="h-11 px-5" onClick={() => setStep("reset")}>
            Restablecer contraseña
          </Button>
          {active ? (
            <Button variant="outline" className="h-11 px-5" onClick={() => setStep("deactivate")}>
              Desactivar cuenta
            </Button>
          ) : (
            <Button className="h-11 px-5" disabled={pending} onClick={() => perform(() => setActiveAction(userId, true))}>
              Activar cuenta
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
