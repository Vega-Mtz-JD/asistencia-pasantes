"use client";

import { useActionState } from "react";
import { Field, FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
import { changePassword } from "./actions";

export function PasswordForm() {
  const [error, action, pending] = useActionState(changePassword, null);
  return (
    <form action={action} className="grid max-w-sm gap-5">
      <Field label="Contraseña actual" name="current" type="password" autoComplete="current-password" required />
      <Field label="Contraseña nueva" name="next" type="password" autoComplete="new-password" required />
      <Field label="Repite la contraseña nueva" name="repeat" type="password" autoComplete="new-password" required />
      <p className="text-sm text-muted-foreground">Usa al menos 10 caracteres.</p>
      <FormError>{error}</FormError>
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Cambiando…" : "Cambiar contraseña"}
      </Button>
    </form>
  );
}
