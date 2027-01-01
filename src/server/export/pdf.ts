import { dirname } from "node:path";
import pdfmake from "pdfmake";
import Roboto from "pdfmake/fonts/Roboto";
import type { Content, TableCell } from "pdfmake/interfaces";
import { REVIEW_LABELS } from "@/lib/day";
import { monthName, shiftMonth } from "@/lib/month";
import { dayFigures, KIND_NAMES, SHEET_COLUMNS, type Column, type ReportDay } from "@/lib/report";
import { describeShifts, hoursOf, scheduledHalves, sheetHours, SHIFT_LABELS } from "@/lib/shift";
import { addDays, formatDate, formatDay, laPazDate, laPazTime } from "@/lib/time";
import { NIGHT } from "./brand";
import type { ReportRow } from "@/server/reports";

// Solo puede abrir su propia letra: ninguna dirección ni otro archivo del servidor.
const fontFolder = dirname(Roboto.Roboto.normal);
pdfmake.setFonts(Roboto);
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((path) => dirname(path) === fontFolder);

const GREY = "#55607f";
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);
const headCell = (text: string, alignment: "left" | "right" = "left"): TableCell =>
  ({ text, alignment, bold: true, color: "#ffffff", fillColor: NIGHT });
const head = (labels: string[]): TableCell[] => labels.map((text) => headCell(text));
const lines = {
  hLineWidth: (row: number) => (row === 0 ? 0 : 0.5),
  vLineWidth: () => 0,
  hLineColor: () => "#b9c3da",
  paddingTop: () => 2.5,
  paddingBottom: () => 2.5,
};

/** Lo que hace falta saber de un día para entender lo que suma, sin horas exactas. */
function noteOf(day: ReportDay, halves: number): string {
  if (!halves) return REVIEW_LABELS[day.status];
  if (day.holiday) return `Feriado: ${day.holiday}`;
  const expected = scheduledHalves(day.schedule?.blocks ?? []);
  if (!expected) return "Fuera de su horario";
  const extra = halves - expected;
  return extra > 0 ? `Se quedó ${extra === 1 ? "medio día" : "un día"} más` : "";
}

const dayRow = (day: ReportDay): TableCell[] => {
  const { halves } = dayFigures(day);
  return [
    formatDay(day.date), halves ? SHIFT_LABELS[halves] : "",
    { text: halves ? String(hoursOf(halves)) : "", alignment: "right" }, noteOf(day, halves),
  ];
};

/** "Medio tiempo", "Tiempo completo" o ambos, según los horarios que rigieron esos días. */
function scheduleOf(days: ReportDay[]): string {
  const kinds = new Set(days.map((day) => scheduledHalves(day.schedule?.blocks ?? [])));
  return [kinds.has(1) && "Medio tiempo", (kinds.has(2) || kinds.has(3)) && "Tiempo completo"]
    .filter(Boolean).join(" y ").replace("y T", "y t") || "Sin horario en estas fechas";
}

/** "enero de 2027" si es el mes completo. */
function periodOf(from: string, to: string): string {
  const month = from.slice(0, 7);
  return from.endsWith("-01") && to === addDays(`${shiftMonth(month, 1)}-01`, -1)
    ? monthName(month) : `Del ${formatDate(from)} al ${formatDate(to)}`;
}

const pendingNote = (days: number) =>
  days === 1 ? "Falta revisar 1 día, que no suma todavía." : `Faltan revisar ${days} días, que no suman todavía.`;

const signature = (who: string): Content => ({
  stack: [
    { canvas: [{ type: "line", x1: 23, y1: 0, x2: 223, y2: 0, lineWidth: 0.5 }] },
    { text: who, alignment: "center", margin: [0, 4, 0, 0] },
  ],
});

function personSheet({ name, areaName, totals, days }: ReportRow): Content[] {
  const facts = [["Pasante", name], ["Área", areaName], ["Horario", scheduleOf(days)]];
  return [
    {
      layout: "noBorders", margin: [0, 0, 0, 10],
      table: { body: facts.map(([label, text]) => [{ text: label, color: GREY }, { text, bold: label === "Pasante" }]) },
    },
    {
      layout: lines,
      table: {
        headerRows: 1, dontBreakRows: true, widths: [150, 150, 50, "*"],
        body: [
          [...head(["Fecha", "Jornada"]), headCell("Horas", "right"), ...head(["Observaciones"])],
          ...days.map(dayRow),
          [
            { text: "Total", bold: true }, { text: describeShifts(totals), bold: true },
            { text: `${sheetHours(totals)} horas`, bold: true, alignment: "right", noWrap: true }, "",
          ],
        ],
      },
    },
    ...(totals.openDays ? [{ text: pendingNote(totals.openDays), color: GREY, margin: [4, 8, 0, 0] } as Content] : []),
    {
      unbreakable: true, margin: [0, 48, 0, 0],
      columns: [signature("Firma del pasante"), signature("Firma y sello del responsable")],
    },
  ];
}

const GROUP: Column[] = [
  ...SHEET_COLUMNS,
  { label: KIND_NAMES.absent, value: (t) => String(t.absent) },
  { label: KIND_NAMES.justified, value: (t) => String(t.justified) },
  { label: "Por revisar", value: (t) => String(t.openDays) },
];

function groupSheet(rows: ReportRow[]): Content[] {
  return [
    {
      layout: lines,
      table: {
        headerRows: 1, dontBreakRows: true, widths: ["*", "*", ...GROUP.map(() => "auto")],
        body: [
          head(["Pasante", "Área", ...GROUP.map(({ label }) => label)]),
          ...rows.map((row): TableCell[] => [row.name, row.areaName, ...GROUP.map(({ value }) => value(row.totals))]),
        ],
      },
    },
    { text: "Los días por revisar no suman todavía.", color: GREY, fontSize: 8, margin: [0, 16, 0, 0] },
  ];
}

/** La planilla para imprimir. Con `detail`, los días de la única persona y el espacio para firmar. */
export function reportPdf(
  rows: ReportRow[],
  info: { from: string; to: string; by: string; now: Date; detail: boolean },
): Promise<Buffer> {
  const [person] = rows;
  const detail = info.detail && person !== undefined;
  const made = `Generado por ${info.by} el ${formatDate(laPazDate(info.now))}, ${laPazTime(info.now)}`;
  return pdfmake.createPdf({
    info: { title: "Planilla de asistencia" },
    language: "es",
    pageSize: "LETTER",
    pageOrientation: detail ? "portrait" : "landscape",
    pageMargins: [40, 36, 40, 44],
    defaultStyle: { font: "Roboto", fontSize: 9 },
    footer: (page: number, count: number) => ({
      margin: [40, 12, 40, 0], color: GREY, fontSize: 8,
      columns: [{ text: made }, { text: `Página ${page} de ${count}`, alignment: "right" }],
    }),
    content: [
      { text: "Planilla de asistencia", fontSize: 18, bold: true, color: NIGHT },
      { text: capitalize(periodOf(info.from, info.to)), fontSize: 11, margin: [0, 2, 0, 10] },
      ...(!person ? [{ text: "Sin datos en estas fechas.", fontSize: 11 }] : detail ? personSheet(person) : groupSheet(rows)),
    ],
  }).getBuffer();
}
