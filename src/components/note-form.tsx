"use client";

import { useState, useTransition } from "react";
import { saveNoteAction } from "@/app/notes-actions";
import { FormError, TextField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { attempt } from "@/hooks/use-form-action";

/** El botón que se tocó ya no está: sin esto el foco se pierde. */
const focus = (node: HTMLElement | null) => node?.focus();

/** La nota personal de un día. Con el campo vacío se borra. */
export function NoteForm({ date, text }: { date: string; text: string }) {
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <div className="grid justify-items-start gap-2">
      {editing ? (
        <form className="grid w-full gap-3" onSubmit={(event) => {
          event.preventDefault();
          const written = String(new FormData(event.currentTarget).get("note"));
          startTransition(async () => {
            const result = await attempt(() => saveNoteAction(date, written));
            setError(result.ok ? undefined : result.error);
            if (!result.ok) return;
            setMessage(written.trim() ? "Nota guardada." : "Nota borrada.");
            setEditing(false);
          });
        }}>
          <TextField label="Mi nota" name="note" rows={3} maxLength={500} defaultValue={text} autoFocus
            hint="En el sistema solo tú ves esta nota. Déjala vacía para borrarla." />
          <FormError>{error}</FormError>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" className="h-11 px-5" disabled={pending}>{pending ? "Guardando…" : "Guardar nota"}</Button>
            <Button variant="ghost" className="h-11 px-4" disabled={pending} onClick={() => {
              setEditing(false);
              setError(undefined);
            }}>Cancelar</Button>
          </div>
        </form>
      ) : (
        <>
          {text && <p className="w-full break-words whitespace-pre-line"><span className="text-muted-foreground">Mi nota: </span>{text}</p>}
          <Button variant="ghost" className="-ml-3 h-11 px-3" onClick={() => {
            setEditing(true);
            setMessage(undefined);
          }}>{text ? "Editar nota" : "Agregar nota"}</Button>
        </>
      )}
      {message && <p ref={focus} role="status" tabIndex={-1} className="text-muted-foreground outline-none">{message}</p>}
    </div>
  );
}
