"use client";

import { Ellipsis } from "lucide-react";
import { useRef } from "react";

/** Lo que no entra en la barra del celular. El navegador la cierra con Escape o al tocar afuera. */
export function MoreMenu({ className, children }: { className: string; children: React.ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  return (
    <>
      <button type="button" popoverTarget="mas" className={className}>
        <Ellipsis aria-hidden="true" className="size-5" />
        Más
      </button>
      <div ref={panel} id="mas" popover="auto" role="region" aria-label="Más opciones"
        // Al elegir un destino la página cambia sin recargar: hay que cerrarlo.
        onClick={(event) => { if ((event.target as Element).closest("a")) panel.current?.hidePopover(); }}
        className="inset-x-3 top-auto bottom-[calc(5rem+env(safe-area-inset-bottom))] m-0 max-h-[calc(100dvh-6rem-env(safe-area-inset-bottom))] w-auto max-w-none overflow-y-auto rounded-xl border bg-card p-3 text-card-foreground shadow-xl backdrop:bg-[#0b1130]/50">
        {children}
      </div>
    </>
  );
}
