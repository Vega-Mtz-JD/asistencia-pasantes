"use client";

import { FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/hooks/use-form-action";
import { removeHolidayAction } from "./actions";

export function RemoveHoliday({ date, name }: { date: string; name: string }) {
  const { form, pending, error } = useFormAction(removeHolidayAction);
  return (
    <form {...form} className="grid justify-items-end gap-2">
      <input type="hidden" name="date" value={date} />
      <Button type="submit" variant="outline" disabled={pending} aria-label={`Quitar ${name}`}>Quitar</Button>
      <FormError>{error}</FormError>
    </form>
  );
}
