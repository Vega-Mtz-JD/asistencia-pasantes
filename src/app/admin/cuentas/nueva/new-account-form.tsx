"use client";

import Link from "next/link";
import { Field, FormError, SelectField } from "@/components/form";
import { Button, buttonVariants } from "@/components/ui/button";
import { useFormAction } from "@/hooks/use-form-action";
import { ROLE_LABELS, ROLES } from "@/lib/roles";
import { createAccountAction } from "../actions";
import { TemporaryPassword } from "../temporary-password";

export function NewAccountForm() {
  const { result, error, pending, onSubmit } = useFormAction(createAccountAction);

  if (result?.ok)
    return (
      <div className="grid gap-6">
        <p className="text-lg">La cuenta de {result.data.email} está lista.</p>
        <TemporaryPassword value={result.data.temporaryPassword} />
        <Link
          href={`/admin/cuentas/${result.data.userId}`}
          className={buttonVariants({ className: "h-11 w-fit px-5" })}
        >
          Completar sus datos
        </Link>
      </div>
    );

  return (
    <form onSubmit={onSubmit} className="grid max-w-md gap-5">
      <Field label="Nombre completo" name="name" autoComplete="off" required />
      <Field label="Correo" name="email" type="text" inputMode="email" autoCapitalize="none" autoComplete="off" required />
      <SelectField label="Rol" name="role" defaultValue="intern">
        {ROLES.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
      </SelectField>
      <FormError>{error}</FormError>
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Creando…" : "Crear cuenta"}
      </Button>
    </form>
  );
}
