import { dirname } from "node:path";
import pdfmake from "pdfmake";
import Roboto from "pdfmake/fonts/Roboto";
import type { TableCell } from "pdfmake/interfaces";
import { REVIEW_LABELS } from "@/lib/day";
import { COLUMNS, dayFigures, type ReportDay } from "@/lib/report";
import { formatDate, formatDay, laPazDate, laPazTime } from "@/lib/time";
import { describeSegment, formatDuration } from "@/lib/workday";
import type { ReportRow } from "@/server/reports";

// Solo puede abrir su propia letra: ninguna dirección ni otro archivo del servidor.
const fontFolder = dirname(Roboto.Roboto.normal);
pdfmake.setFonts(Roboto);
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((path) => dirname(path) === fontFolder);

const NAVY = "#1b2a6b";
const GREY = "#55607f";
const head = (labels: string[]): TableCell[] => labels.map((text) => ({ text, bold: true, color: NAVY }));
const lines = {
  hLineWidth: (row: number) => (row === 0 ? 0 : 0.5),
  vLineWidth: () => 0,
  hLineColor: () => "#b9c3da",
  paddingTop: () => 4,
  paddingBottom: () => 4,
};

const dayRow = (day: ReportDay): TableCell[] => {
  const { kind, minutes, lateMinutes } = dayFigures(day);
  return [
    formatDay(day.date),
    day.segments.map(describeSegment).join(", ") || (day.holiday ? `Feriado: ${day.holiday}` : "Sin registro"),
    kind === "attended" ? formatDuration(minutes) : "",
    lateMinutes ? formatDuration(lateMinutes) : "",
    REVIEW_LABELS[day.status],
  ];
};

/** El informe para imprimir. Con `detail`, los días de la única persona y el espacio para firmar. */
export function reportPdf(
  rows: ReportRow[],
  info: { from: string; to: string; by: string; now: Date; detail: boolean },
): Promise<Buffer> {
  const [person] = rows;
  const detail = info.detail && person !== undefined;
  const made = `Generado por ${info.by} el ${formatDate(laPazDate(info.now))}, ${laPazTime(info.now)}`;
  return pdfmake.createPdf({
    info: { title: "Informe de asistencia" },
    language: "es",
    pageSize: "LETTER",
    pageOrientation: detail ? "portrait" : "landscape",
    pageMargins: [40, 40, 40, 48],
    defaultStyle: { font: "Roboto", fontSize: 9 },
    footer: (page: number, count: number) => ({
      margin: [40, 12, 40, 0], color: GREY, fontSize: 8,
      columns: [{ text: made }, { text: `Página ${page} de ${count}`, alignment: "right" }],
    }),
    content: [
      { text: "Informe de asistencia", fontSize: 20, color: NAVY },
      { text: `Del ${formatDate(info.from)} al ${formatDate(info.to)}`, fontSize: 11, margin: [0, 4, 0, 16] },
      !person ? { text: "Sin datos en estas fechas.", fontSize: 11 }
        : detail ? [
          { text: person.name, fontSize: 14, bold: true },
          { text: person.areaName, color: GREY, margin: [0, 2, 0, 12] },
          {
            layout: lines, margin: [0, 0, 0, 20],
            table: {
              widths: ["*", "*", "*"],
              body: [0, 3, 6].map((start) => COLUMNS.slice(start, start + 3).map(({ label, value }) => ({
                stack: [{ text: label, color: GREY }, { text: value(person.totals), fontSize: 11 }],
              }))),
            },
          },
          {
            layout: lines,
            table: {
              headerRows: 1, dontBreakRows: true, widths: [120, "*", 65, 65, 65],
              body: [head(["Día", "Horario marcado", "Horas", "Atraso", "Revisión"]), ...person.days.map(dayRow)],
            },
          },
          {
            unbreakable: true, margin: [0, 64, 0, 0],
            stack: [
              { canvas: [{ type: "line", x1: 156, y1: 0, x2: 376, y2: 0, lineWidth: 0.5 }] },
              { text: "Firma y sello del responsable", alignment: "center", margin: [0, 4, 0, 0] },
            ],
          },
        ] : {
          layout: lines,
          table: {
            headerRows: 1, dontBreakRows: true, widths: ["*", ...COLUMNS.map(() => "auto")],
            body: [
              head(["Pasante", ...COLUMNS.map(({ label }) => label)]),
              ...rows.map((row): TableCell[] => [
                { stack: [{ text: row.name }, { text: row.areaName, color: GREY, fontSize: 8 }] },
                ...COLUMNS.map(({ value }) => value(row.totals)),
              ]),
            ],
          },
        },
      {
        margin: [0, 16, 0, 0], color: GREY, fontSize: 8,
        text: "Sin registro: día esperado que todavía nadie revisó; no es una falta. "
          + "Diferencia: horas hechas menos las de su horario, solo en días revisados.",
      },
    ],
  }).getBuffer();
}
