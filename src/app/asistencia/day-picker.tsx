"use client";

import { useRouter } from "next/navigation";
import { Field } from "@/components/form";
import { Button } from "@/components/ui/button";

/** Lleva a un día que no está en la lista, para pedir que se agregue. */
export function DayPicker({ min, max }: { min: string; max: string }) {
  const router = useRouter();
  if (min > max) return null;
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
      event.preventDefault();
      router.push(`/asistencia/${new FormData(event.currentTarget).get("date")}`);
    }}>
      <Field label="¿Falta un día en que viniste?" name="date" type="date" min={min} max={max} required />
      <Button type="submit" variant="outline" className="h-11 px-5">Abrir ese día</Button>
    </form>
  );
}
