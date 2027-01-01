import { requireUser } from "@/server/guard";
import { reportExcel } from "@/server/export/excel";
import { reportPdf } from "@/server/export/pdf";
import { getFilters, getInternDays, getReport } from "@/server/reports";
import { readQuery } from "../query";

const FORMATS = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
const isFormat = (value: unknown): value is keyof typeof FORMATS => typeof value === "string" && Object.hasOwn(FORMATS, value);

/** El mismo informe de la pantalla, en un archivo que se genera al pedirlo y no se guarda. */
export async function GET(request: Request) {
  const user = await requireUser("admin", "supervisor", "viewer");

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const { range, error, areaId, internId } = readQuery(params);
  const { formato } = params;
  if (!isFormat(formato)) return new Response("Elige pdf o xlsx.", { status: 400 });
  if (error) return new Response(error, { status: 400 });

  // Un filtro ajeno, mal escrito o inexistente responde igual, y nunca se ignora.
  const filters = await getFilters(user.id);
  const known = (asked: string, id: string | undefined, all: { id: string }[]) =>
    !asked || all.some((item) => item.id === id);
  if (!known(params.area, areaId, filters.areas) || !known(params.pasante, internId, filters.interns))
    return new Response(null, { status: 404 });

  const person = internId ? await getInternDays(user.id, internId, range) : null;
  const rows = person ? [person.row] : await getReport(user.id, { ...range, areaId });
  const file = formato === "pdf"
    ? await reportPdf(rows, { ...range, by: user.name, now: new Date(), detail: person !== null })
    : await reportExcel(rows, range);
  return new Response(new Uint8Array(file), {
    headers: {
      "content-type": FORMATS[formato],
      "content-disposition": `attachment; filename="asistencia-${range.from}-a-${range.to}.${formato}"`,
      "cache-control": "private, no-store",
    },
  });
}
