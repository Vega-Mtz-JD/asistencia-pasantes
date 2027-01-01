import writeXlsxFile, { type Row } from "write-excel-file/node";
import { REVIEW_LABELS } from "@/lib/day";
import { dayFigures, KIND_NAMES } from "@/lib/report";
import { hoursOf, SHIFT_LABELS, sheetHours } from "@/lib/shift";
import { describeSegment } from "@/lib/workday";
import { NIGHT } from "./brand";
import type { ReportRow } from "@/server/reports";

const head = (labels: string[]): Row => labels.map((value) => ({
  value, fontWeight: "bold" as const, wrap: true, textColor: "#ffffff", backgroundColor: NIGHT, alignVertical: "center" as const,
}));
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
  // Los totales van en jornadas, como la planilla. Las horas exactas están en "Días".
  const summary: Row[] = [
    head([
      "Pasante", "Área", "Desde", "Hasta", "Medios días", "Días completos", "Total de horas", "No vino", "Justificado",
      "Por revisar", "Revisado hasta",
    ]),
    ...empty,
    ...rows.map(({ name, areaName, reviewedThrough, totals: t }): Row => [
      text(name), text(areaName), day(from), day(to), count(t.halfDays), count(t.fullDays), count(sheetHours(t)),
      count(t.absent), count(t.justified), count(t.openDays), day(reviewedThrough),
    ]),
  ];
  const days: Row[] = [
    head(["Pasante", "Área", "Fecha", "Jornada", "Horas de planilla", "Horario marcado", "Horas exactas", "Horas esperadas", "Minutos de atraso", "Registro", "Revisión", "Feriado"]),
    ...empty,
    ...rows.flatMap((row) => row.days.map((one): Row => {
      const { kind, minutes, expectedMinutes, lateMinutes, halves } = dayFigures(one);
      return [
        text(row.name), text(row.areaName), day(one.date), halves ? text(SHIFT_LABELS[halves]) : null, count(hoursOf(halves)),
        text(one.segments.map(describeSegment).join(", ")),
        duration(minutes), duration(expectedMinutes), count(lateMinutes), text(KIND_NAMES[kind]),
        text(REVIEW_LABELS[one.status]), one.holiday ? text(one.holiday) : null,
      ];
    })),
  ];
  return writeXlsxFile([
    { data: summary, sheet: "Resumen", stickyRowsCount: 1, columns: columns(28, 20, 12, 12, 10, 11, 10, 9, 12, 10, 13) },
    { data: days, sheet: "Días", stickyRowsCount: 1, columns: columns(28, 20, 12, 13, 10, 30, 9, 11, 11, 13, 13, 20) },
  ]).toBuffer();
}
