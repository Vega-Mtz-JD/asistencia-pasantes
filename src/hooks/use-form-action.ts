"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/server/action";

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
    startTransition(async () => setResult(await action(data)));
  };
  return { result, pending, onSubmit, error: result && !result.ok ? result.error : null };
}
