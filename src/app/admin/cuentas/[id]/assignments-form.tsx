"use client";

import { FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/hooks/use-form-action";
import type { Area, Targets } from "@/server/organization";
import { setAssignmentsAction } from "../actions";

type InternOption = { id: string; name: string; areaName: string; active: boolean };

function Option({ name, value, checked, children }: {
  name: string; value: string; checked: boolean; children: React.ReactNode;
}) {
  return (
    <label className="flex items-center gap-3 py-1.5">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="size-5 accent-primary" />
      <span className="min-w-0 break-words">{children}</span>
    </label>
  );
}

export function AssignmentsForm({ assigneeId, areas, interns, current }: {
  assigneeId: string; areas: Area[]; interns: InternOption[]; current: Targets;
}) {
  const { result, error, pending, onSubmit } = useFormAction((data) => setAssignmentsAction(assigneeId, data));
  return (
    <form onSubmit={onSubmit} className="grid gap-6">
      <div>
        <h2 className="text-2xl font-semibold">A quiénes ve</h2>
        <p className="text-muted-foreground">Un área incluye a todos sus pasantes, también a los que lleguen después.</p>
      </div>
      <div className="grid gap-8 sm:grid-cols-2">
        <fieldset>
          <legend className="mb-2 text-lg font-semibold">Áreas completas</legend>
          {areas.length === 0 && <p>Todavía no hay áreas.</p>}
          {areas.map((area) => (
            <Option key={area.id} name="areaId" value={area.id} checked={current.areaIds.includes(area.id)}>
              {`${area.name} (piso ${area.floor})`}
            </Option>
          ))}
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-lg font-semibold">Pasantes sueltos</legend>
          {interns.length === 0 && <p>Todavía no hay pasantes con sus datos completos.</p>}
          {interns.map((intern) => (
            <Option key={intern.id} name="internId" value={intern.id} checked={current.internIds.includes(intern.id)}>
              {intern.name}, {intern.areaName}{!intern.active && " (inactiva)"}
            </Option>
          ))}
        </fieldset>
      </div>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending} className="h-11 px-5">{pending ? "Guardando…" : "Guardar asignaciones"}</Button>
        <p role="status">{result?.ok && !pending && "Asignaciones guardadas."}</p>
      </div>
    </form>
  );
}
