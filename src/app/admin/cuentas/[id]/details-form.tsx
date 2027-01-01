"use client";

import { Field, FormError, SelectField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/hooks/use-form-action";
import { ROLE_LABELS, ROLES } from "@/lib/roles";
import type { AccountRow } from "@/server/accounts";
import { updateAccountAction } from "../actions";

export function DetailsForm({ account, own }: { account: AccountRow; own: boolean }) {
  const { result, error, pending, form } = useFormAction((data) => updateAccountAction(account.id, data));
  return (
    <form {...form} className="grid gap-5">
      <h2 className="text-2xl font-semibold">Datos de la cuenta</h2>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Nombre completo" name="name" defaultValue={account.name} autoComplete="off" required />
        <Field label="Correo" name="email" type="text" inputMode="email" autoCapitalize="none"
          defaultValue={account.email} autoComplete="off" required />
        {!own && (
          <SelectField label="Rol" name="role" defaultValue={account.role}>
            {ROLES.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
          </SelectField>
        )}
      </div>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending} className="h-11 px-5">{pending ? "Guardando…" : "Guardar cuenta"}</Button>
        <p role="status">{result?.ok && !pending && "Cuenta guardada."}</p>
      </div>
    </form>
  );
}
