"use client";

import { Button } from "@/components/ui/button";
import { useFormAction } from "@/hooks/use-form-action";
import { setDescriptionAction } from "./actions";

export function DescriptionForm({ date, description }: { date: string; description: string | null }) {
  const { result, error, pending, form } = useFormAction(setDescriptionAction);
  return (
    <form {...form} className="grid gap-3">
      <input type="hidden" name="date" value={date} />
      <label className="grid gap-1.5">
        ¿Qué hiciste hoy? (opcional)
        <textarea name="description" rows={3} maxLength={500} defaultValue={description ?? ""}
          className="w-full rounded-lg border border-input bg-card px-4 py-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring" />
      </label>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <div className="flex items-center gap-4">
        <Button type="submit" variant="outline" disabled={pending} className="h-11 px-5 text-base">
          {pending ? "Guardando…" : "Guardar"}
        </Button>
        <p role="status">{result?.ok && !pending && "Guardado."}</p>
      </div>
    </form>
  );
}
