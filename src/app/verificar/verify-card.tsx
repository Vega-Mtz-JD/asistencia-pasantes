"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Avatar } from "@/components/avatar";
import { FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
import { attempt } from "@/hooks/use-form-action";
import { verifyAction } from "./actions";

export function VerifyCard({ internId, name, areaName, last, verifiedAt }: {
  internId: string;
  name: string;
  areaName: string;
  /** Por ejemplo, "Llegada a las 08:02". */
  last: string | null;
  verifiedAt: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const verify = () =>
    startTransition(async () => {
      const result = await attempt(() => verifyAction(internId));
      setError(result.ok ? null : result.error);
    });

  return (
    <section className="grid max-w-md gap-5">
      <Avatar id={internId} name={name} className="size-20 text-3xl" />
      <div>
        <h2 className="text-4xl font-semibold text-balance break-words">{name}</h2>
        <p className="text-xl text-muted-foreground">{areaName}</p>
      </div>
      {last ? (
        <p className="text-xl tabular-nums">{last}</p>
      ) : (
        <p className="text-lg">{name.split(" ")[0]} todavía no marcó hoy. Pídele que marque primero.</p>
      )}
      <FormError>{error}</FormError>
      <div role="status">
        {verifiedAt && (
          <p className="rounded-lg bg-primary/10 px-4 py-3 text-lg font-medium tabular-nums">
            Verificado a las {verifiedAt}
          </p>
        )}
      </div>
      {!last ? (
        <Button variant="outline" className="h-12 text-base" disabled={pending}
          onClick={() => startTransition(() => router.refresh())}>
          Actualizar
        </Button>
      ) : !verifiedAt && (
        <Button className="h-14 text-lg" disabled={pending} onClick={verify}>
          {pending ? "Verificando…" : "Verificar"}
        </Button>
      )}
    </section>
  );
}
