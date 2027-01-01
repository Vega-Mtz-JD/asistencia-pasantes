"use client";

import { useState } from "react";
import { Field, FormError, TextField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { useFormAction } from "@/hooks/use-form-action";
import { locate } from "@/lib/locate";
import type { Office } from "@/server/office";
import { saveOfficeAction } from "./actions";

export function OfficeForm({ office, currentIp }: { office: Office | null; currentIp: string | null }) {
  const { result, error, pending, form } = useFormAction(saveOfficeAction);
  const [coordinates, setCoordinates] = useState(office ? `${office.latitude}, ${office.longitude}` : "");
  const [networks, setNetworks] = useState(office?.networks.join("\n") ?? "");
  const [searching, setSearching] = useState(false);
  const [note, setNote] = useState("");

  async function fillLocation() {
    setSearching(true);
    setNote("");
    const position = await locate(navigator, new AbortController().signal);
    setSearching(false);
    if (!position) {
      setNote("No pudimos obtener tu ubicación. Copia las coordenadas desde un mapa.");
      return;
    }
    // Cinco decimales son cerca de un metro.
    setCoordinates([position.latitude, position.longitude].map((value) => Number(value.toFixed(5))).join(", "));
    setNote(`El margen de error es de unos ${Math.round(position.accuracy)} m. Si pasa de 50, mejor copia las coordenadas desde un mapa.`);
  }

  return (
    <form {...form} className="grid max-w-2xl gap-6">
      <div className="grid gap-3">
        <Field label="Coordenadas" name="coordinates" value={coordinates} required autoComplete="off"
          onChange={(event) => setCoordinates(event.target.value)}
          hint="En un mapa, mantén presionado el edificio y copia los dos números. Ejemplo: -16.5, -68.13" />
        <Button type="button" variant="outline" className="h-11 w-fit px-4" disabled={searching} onClick={fillLocation}>
          {searching ? "Buscando…" : "Usar mi ubicación actual"}
        </Button>
        <p role="status">{note}</p>
      </div>
      <Field label="Radio en metros" name="radiusMeters" type="number" min={30} max={1000} required
        defaultValue={office?.radiusMeters ?? 100} hint="Hasta qué distancia se considera dentro de la oficina." />
      <div className="grid gap-3">
        <TextField label="Redes de la oficina (opcional)" name="networks" rows={3} value={networks}
          onChange={(event) => setNetworks(event.target.value)}
          hint="Una dirección de internet por línea. El proveedor puede cambiarla; si eso pasa, actualízala aquí." />
        {currentIp && !networks.split("\n").includes(currentIp) && (
          <Button type="button" variant="outline" className="h-11 w-fit px-4"
            onClick={() => setNetworks((all) => [all.trim(), currentIp].filter(Boolean).join("\n"))}>
            Agregar esta conexión
          </Button>
        )}
      </div>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending} className="h-11 px-5">{pending ? "Guardando…" : "Guardar oficina"}</Button>
        <p role="status">{result?.ok && !pending && "Oficina guardada."}</p>
      </div>
    </form>
  );
}
