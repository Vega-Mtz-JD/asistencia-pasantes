import { laPazDate } from "@/lib/time";
import { readRange } from "@/lib/range";

type Params = Record<string, string | string[] | undefined>;

/** Un identificador de la dirección. Lo que no es un texto normal se ignora. */
const readId = (value: Params[string]) =>
  typeof value === "string" && /^[\w-]{1,64}$/.test(value) ? value : undefined;

/** Fechas y filtros de la dirección, iguales para la pantalla y las descargas. */
export function readQuery(params: Params) {
  const { error, ...range } = readRange(params.desde, params.hasta, laPazDate(new Date()));
  return { range, error, areaId: readId(params.area), internId: readId(params.pasante) };
}

/** Dirección con esas fechas y filtros. */
export function toQuery(filter: { from: string; to: string; areaId?: string; internId?: string }): string {
  const query = new URLSearchParams({ desde: filter.from, hasta: filter.to });
  if (filter.areaId) query.set("area", filter.areaId);
  if (filter.internId) query.set("pasante", filter.internId);
  return query.toString();
}
