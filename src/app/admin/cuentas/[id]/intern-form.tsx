"use client";

import Link from "next/link";
import { useState } from "react";
import { Field, FormError, SelectField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/hooks/use-form-action";
import { WEEKDAYS, type ScheduleBlock } from "@/lib/schedule";
import type { Area, InternInput } from "@/server/organization";
import { saveInternAction } from "../actions";

const DEFAULT_SCHEDULE: ScheduleBlock[] = [1, 2, 3, 4, 5].map((weekday) => ({
  weekday, startTime: "08:00", endTime: "12:00",
}));

export function InternForm({
  userId, areas, intern,
}: { userId: string; areas: Area[]; intern: InternInput | null }) {
  const [rows, setRows] = useState(() =>
    (intern?.schedule ?? DEFAULT_SCHEDULE).map((block, key) => ({ ...block, key })),
  );
  const { result, error, pending, form } = useFormAction((data) => saveInternAction(userId, data));

  const change = (key: number, patch: Partial<ScheduleBlock>) =>
    setRows((all) => all.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const add = () =>
    setRows((all) => [
      ...all,
      {
        weekday: Math.min((all.at(-1)?.weekday ?? 0) + 1, 7), startTime: "08:00", endTime: "12:00",
        key: Math.max(-1, ...all.map((row) => row.key)) + 1,
      },
    ]);

  if (areas.length === 0)
    return (
      <p>
        Para completar sus datos, primero{" "}
        <Link href="/admin/areas" className="font-semibold text-primary underline underline-offset-4">agrega un área</Link>.
      </p>
    );

  return (
    <form {...form} className="grid grid-cols-1 gap-6">
      <h2 className="text-2xl font-semibold">Datos de la pasantía</h2>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <SelectField label="Área" name="areaId" defaultValue={intern?.areaId ?? ""} required>
          <option value="" disabled>Elige un área</option>
          {areas.map((area) => <option key={area.id} value={area.id}>{`${area.name} (piso ${area.floor})`}</option>)}
        </SelectField>
        <Field label="Carrera" name="career" defaultValue={intern?.career} autoComplete="off" required />
        <Field label="Inicio de la pasantía" name="startDate" type="date" defaultValue={intern?.startDate} required />
        <Field label="Fin de la pasantía (opcional)" name="endDate" type="date" defaultValue={intern?.endDate} />
        <Field label="Tolerancia en minutos" name="toleranceMinutes" type="number" min={0} max={120}
          defaultValue={intern?.toleranceMinutes ?? 15} required hint="Llegar dentro de este margen no cuenta como atraso." />
      </div>

      <fieldset className="grid gap-4">
        <legend className="mb-3 text-lg font-semibold">Horario</legend>
        <input type="hidden" name="schedule"
          value={JSON.stringify(rows.map(({ weekday, startTime, endTime }) => ({ weekday, startTime, endTime })))} />
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-2 items-end gap-3 border-b pb-4 sm:grid-cols-[10rem_8rem_8rem_auto] sm:justify-start">
            <div className="col-span-2 sm:col-span-1">
              <SelectField label="Día" value={row.weekday} onChange={(e) => change(row.key, { weekday: Number(e.target.value) })}>
                {WEEKDAYS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
              </SelectField>
            </div>
            <Field label="Entrada" type="time" value={row.startTime} required onChange={(e) => change(row.key, { startTime: e.target.value })} />
            <Field label="Salida" type="time" value={row.endTime} required onChange={(e) => change(row.key, { endTime: e.target.value })} />
            <Button type="button" variant="outline" className="h-11 w-fit px-4"
              onClick={() => setRows((all) => all.filter((item) => item.key !== row.key))}>
              Quitar
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" className="h-11 w-fit px-4" onClick={add}>Agregar horario</Button>
      </fieldset>

      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending} className="h-11 px-5">{pending ? "Guardando…" : "Guardar datos"}</Button>
        <p role="status">{result?.ok && !pending && "Datos guardados."}</p>
      </div>
    </form>
  );
}
