"use client";

import { useState } from "react";
import { Field, FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/hooks/use-form-action";
import type { Area } from "@/server/organization";
import { saveAreaAction } from "./actions";

export function AreaForm({ area, onClose }: { area?: Area; onClose?: () => void }) {
  const { error, pending, onSubmit } = useFormAction(async (data) => {
    const result = await saveAreaAction(data);
    if (result.ok) onClose?.();
    return result;
  });
  return (
    <form onSubmit={onSubmit} className="grid max-w-2xl gap-4 sm:grid-cols-[1fr_8rem_auto] sm:items-end">
      {area && <input type="hidden" name="id" value={area.id} />}
      <Field label="Nombre" name="name" defaultValue={area?.name} autoComplete="off" required />
      <Field label="Piso" name="floor" defaultValue={area?.floor} autoComplete="off" required />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} className="h-11 px-5">
          {area ? "Guardar área" : "Agregar área"}
        </Button>
        {onClose && (
          <Button type="button" variant="outline" className="h-11 px-5" onClick={onClose}>Cancelar</Button>
        )}
      </div>
      <div className="sm:col-span-3"><FormError>{error}</FormError></div>
    </form>
  );
}

export function AreaRow({ area }: { area: Area }) {
  const [editing, setEditing] = useState(false);
  return (
    <li className="px-2 py-3.5">
      {editing ? (
        <AreaForm area={area} onClose={() => setEditing(false)} />
      ) : (
        <div className="flex items-center justify-between gap-4">
          <p className="min-w-0 break-words">
            <span className="font-semibold">{area.name}</span>
            <span className="text-muted-foreground">, piso {area.floor}</span>
          </p>
          <Button variant="outline" onClick={() => setEditing(true)} aria-label={`Editar ${area.name}`}>Editar</Button>
        </div>
      )}
    </li>
  );
}
