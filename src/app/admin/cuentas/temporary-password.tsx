"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function TemporaryPassword({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div role="status" className="grid max-w-md gap-3 rounded-xl border bg-card p-5">
      <p className="font-medium">Contraseña temporal</p>
      <div className="flex flex-wrap items-center gap-3">
        <code data-testid="temporary-password" className="text-2xl tracking-wide select-all">{value}</code>
        <Button
          variant="outline"
          onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true), () => setCopied(false))}
        >
          {copied ? "Copiada" : "Copiar"}
        </Button>
      </div>
      <p className="text-muted-foreground">Entrégala en persona. No volverá a mostrarse.</p>
    </div>
  );
}
