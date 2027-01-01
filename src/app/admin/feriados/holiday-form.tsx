"use client";

import { Field, FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/hooks/use-form-action";
import { saveHolidayAction } from "./actions";

export function HolidayForm() {
  const { error, pending, onSubmit } = useFormAction(saveHolidayAction);
  return (
    <form onSubmit={onSubmit} className="grid max-w-2xl gap-4 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
      <Field label="Fecha" name="date" type="date" required />
      <Field label="Nombre" name="name" autoComplete="off" required />
      <Button type="submit" disabled={pending} className="h-11 px-5">Agregar feriado</Button>
      <div className="sm:col-span-3"><FormError>{error}</FormError></div>
    </form>
  );
}
