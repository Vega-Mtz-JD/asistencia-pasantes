"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/server/action";

/**
 * Llama a una acción de servidor. Si no llega la respuesta, no se sabe si se guardó:
 * se dice así, en vez de dejar que la pantalla entera se caiga.
 */
export async function attempt<T>(action: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await action();
  } catch (error) {
    unstable_rethrow(error); // Las redirecciones de Next.js también viajan como errores.
    return {
      ok: false,
      error: "No pudimos confirmar si se guardó. Revisa tu internet, recarga la página y compruébalo.",
    };
  }
}

/**
 * Envía un formulario a una acción de servidor sin vaciarlo si hay un error.
 * (Con `<form action>`, React lo limpia siempre al terminar.)
 */
export function useFormAction<T>(action: (data: FormData) => Promise<ActionResult<T>>) {
  const [result, setResult] = useState<ActionResult<T>>();
  const [pending, startTransition] = useTransition();
  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(async () => setResult(await attempt(() => action(data))));
  };
  return {
    result,
    pending,
    // POST: si alguien envía antes de que cargue el código, los datos no van en la dirección.
    form: { onSubmit, method: "post" as const },
    error: result && !result.ok ? result.error : null,
  };
}
