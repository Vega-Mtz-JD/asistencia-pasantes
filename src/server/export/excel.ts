import writeXlsxFile, { type Row } from "write-excel-file/node";
import { REVIEW_LABELS } from "@/lib/day";
import { dayFigures, KIND_NAMES } from "@/lib/report";
import { describeSegment } from "@/lib/workday";
import type { ReportRow } from "@/server/reports";

const head = (labels: string[]): Row => labels.map((value) => ({ value, fontWeight: "bold" as const, wrap: true }));
/** Siempre como texto: un nombre que empieza con "=" no se vuelve fórmula. */
const text = (value: string) => ({ value, type: String });
const count = (value: number) => ({ value, type: Number });
/** Excel guarda las duraciones como partes de un día. */
const duration = (minutes: number) => ({ value: minutes / 1440, type: Number, format: "[h]:mm" });
const day = (date: string | null) => (date ? { value: new Date(date), type: Date, format: "dd/mm/yyyy" } : null);

const columns = (...widths: number[]) => widths.map((width) => ({ width }));

/** El informe para seguir trabajando: un resumen por persona y una fila por día. */
export function reportExcel(rows: ReportRow[], { from, to }: { from: string; to: string }): Promise<Buffer> {
  const empty: Row[] = rows.length ? [] : [[text("Sin datos en estas fechas.")]];
  const summary: Row[] = [
    head([
      "Pasante", "Área", "Desde", "Hasta", "Asistió", "No vino", "Justificado", "Sin registro", "Atrasos",
      "Minutos de atraso", "Horas aceptadas", "Horas por revisar", "Horas totales", "Diferencia en horas", "Revisado hasta",
    ]),
    ...empty,
    ...rows.map(({ name, areaName, reviewedThrough, totals: t }): Row => [
      text(name), text(areaName), day(from), day(to), count(t.attended), count(t.absent), count(t.justified),
      count(t.unrecorded), count(t.lateDays), count(t.lateMinutes), duration(t.acceptedMinutes), duration(t.openMinutes),
      duration(t.acceptedMinutes + t.openMinutes),
      // En horas decimales: Excel no muestra duraciones negativas.
      { value: Math.round(t.differenceMinutes / 0.6) / 100, type: Number, format: "0.00" }, day(reviewedThrough),
    ]),
  ];
  const days: Row[] = [
    head(["Pasante", "Área", "Fecha", "Horario marcado", "Horas", "Horas esperadas", "Minutos de atraso", "Registro", "Revisión", "Feriado"]),
    ...empty,
    ...rows.flatMap((row) => row.days.map((one): Row => {
      const { kind, minutes, expectedMinutes, lateMinutes } = dayFigures(one);
      return [
        text(row.name), text(row.areaName), day(one.date), text(one.segments.map(describeSegment).join(", ")),
        duration(minutes), duration(expectedMinutes), count(lateMinutes), text(KIND_NAMES[kind]),
        text(REVIEW_LABELS[one.status]), one.holiday ? text(one.holiday) : null,
      ];
    })),
  ];
  return writeXlsxFile([
    { data: summary, sheet: "Resumen", stickyRowsCount: 1, columns: columns(28, 20, 12, 12, 9, 9, 12, 10, 9, 11, 11, 11, 10, 12, 13) },
    { data: days, sheet: "Días", stickyRowsCount: 1, columns: columns(28, 20, 12, 30, 9, 11, 11, 13, 13, 20) },
  ]).toBuffer();
}
