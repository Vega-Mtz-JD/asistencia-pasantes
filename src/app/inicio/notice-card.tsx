"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { attempt } from "@/hooks/use-form-action";
import { seenNoticeAction } from "./actions";

/** Se muestra hasta que la persona toca "Entendido". Nunca impide marcar. */
export function NoticeCard() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <section aria-labelledby="aviso" className="grid max-w-xl gap-2 rounded-2xl bg-[#101a4a]/90 px-5 py-4">
      <h2 id="aviso" className="font-semibold">Qué se guarda y quién lo ve</h2>
      <p className="text-sm">
        Tus horas y si marcaste en la oficina o lejos, no el punto exacto.
        Lo ven tus supervisores, tus observadores y quien administra.
      </p>
      <div className="flex flex-wrap items-center gap-x-5">
        <button type="button" disabled={pending}
          className="h-11 rounded-full border border-white/60 px-5 font-medium outline-none focus-visible:ring-3 focus-visible:ring-[#ffd68a] disabled:opacity-80"
          onClick={() => startTransition(async () => {
            const result = await attempt(seenNoticeAction);
            if (result.ok) document.getElementById("saludo")?.focus({ preventScroll: true });
            else setError(result.error);
          })}>
          Entendido
        </button>
        <Link href="/que-se-guarda"
          className="rounded p-2 underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-[#ffd68a]">
          Leer todo
        </Link>
      </div>
      {error && <p role="alert" className="text-sm">{error}</p>}
    </section>
  );
}
