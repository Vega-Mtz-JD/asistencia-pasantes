"use client";

import { useRef, useState } from "react";
import { Field, FormError, TextField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { MAX_SEGMENTS, type Proposed } from "@/lib/correction";

type Row = { key: number; start: string; end: string };

/** El día completo como debió quedar: se cambian, agregan o quitan tramos. */
export function CorrectionForm({ current, pending, error, onSubmit, onCancel }: {
  current: Proposed;
  pending: boolean;
  error: string | null;
  onSubmit: (proposed: Proposed, reason: string) => void;
  onCancel: () => void;
}) {
  /** Los tramos agregados después empiezan aquí. */
  const firstAdded = current.length || 1;
  const nextKey = useRef(firstAdded);
  const heading = useRef<HTMLHeadingElement>(null);
  const [rows, setRows] = useState<Row[]>(() =>
    current.length
      ? current.map(({ start, end }, key) => ({ key, start, end: end ?? "" }))
      : [{ key: 0, start: "", end: "" }],
  );
  const change = (key: number, patch: Partial<Row>) =>
    setRows((all) => all.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  return (
    <form className="grid gap-5" onSubmit={(event) => {
      event.preventDefault();
      onSubmit(
        rows
          .map(({ start, end }) => ({ start, end: end || null }))
          // La mañana olvidada suele escribirse al final. Una hora vacía queda última.
          .sort((a, b) => (a.start || "99").localeCompare(b.start || "99")),
        String(new FormData(event.currentTarget).get("reason")),
      );
    }}>
      <h2 ref={heading} tabIndex={-1} className="text-2xl font-semibold outline-none">Cómo debió quedar</h2>
      {rows.length === 0 && <p>Sin registro: se quitarán todas las horas de este día.</p>}
      {rows.map(({ key, start, end }, i) => (
        <fieldset key={key} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <legend className="sr-only">Tramo {i + 1}</legend>
          <Field label={`Llegada ${i + 1}`} type="time" value={start} autoFocus={i === 0 || key >= firstAdded}
            onChange={(event) => change(key, { start: event.target.value })} />
          <Field label={`Salida ${i + 1}`} type="time" value={end}
            onChange={(event) => change(key, { end: event.target.value })} />
          <Button variant="ghost" className="col-span-2 h-11 justify-self-start px-3 sm:col-span-1"
            onClick={() => {
              heading.current?.focus({ preventScroll: true });
              setRows((all) => all.filter((row) => row.key !== key));
            }}>
            Quitar tramo {i + 1}
          </Button>
        </fieldset>
      ))}
      {rows.length < MAX_SEGMENTS && (
        <Button variant="outline" className="h-11 justify-self-start px-5"
          onClick={() => setRows((all) => [...all, { key: nextKey.current++, start: "", end: "" }])}>
          Agregar tramo
        </Button>
      )}
      <TextField label="Motivo" name="reason" rows={2} maxLength={500} />
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" className="h-11 px-5" disabled={pending}>
          {pending ? "Enviando…" : "Pedir corrección"}
        </Button>
        <Button variant="outline" className="h-11 px-5" disabled={pending} onClick={onCancel}>Cancelar</Button>
      </div>
    </form>
  );
}
