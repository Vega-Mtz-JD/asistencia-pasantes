"use client";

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
          className="w-full rounded-2xl border border-white/40 bg-[#101a4a] px-4 py-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-[#ffd68a]" />
      </label>
      {error && <p role="alert" className="text-[#ffc9cd]">{error}</p>}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={pending}
          className="h-11 rounded-full border border-white/50 px-5 font-medium outline-none hover:bg-white/15 focus-visible:ring-3 focus-visible:ring-[#ffd68a] disabled:opacity-70">
          {pending ? "Guardando…" : "Guardar"}
        </button>
        <p role="status">{result?.ok && !pending && "Guardado."}</p>
      </div>
    </form>
  );
}
