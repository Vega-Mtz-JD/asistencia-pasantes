"use client";

import { Field, FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/hooks/use-form-action";
import { changePassword } from "./actions";

export function PasswordForm() {
  const { error, pending, form } = useFormAction(changePassword);
  return (
    <form {...form} className="grid max-w-sm gap-5">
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
