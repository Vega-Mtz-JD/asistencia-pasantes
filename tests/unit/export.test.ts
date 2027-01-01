import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { totalsOf, type ReportDay } from "@/lib/report";
import { addDays } from "@/lib/time";
import { reportExcel } from "@/server/export/excel";
import { reportPdf } from "@/server/export/pdf";
import type { ReportRow } from "@/server/reports";

const schedule = { toleranceMinutes: 15, blocks: [{ startTime: "08:00", endTime: "12:00" }] };
const week: ReportDay[] = [
  { date: "2027-01-04", status: "accepted", segments: [{ start: "08:02", end: "12:05", minutes: 243 }], holiday: null, schedule },
  { date: "2027-01-05", status: "accepted", segments: [{ start: "08:20", end: "12:00", minutes: 220 }], holiday: null, schedule },
  { date: "2027-01-06", status: "absent", segments: [], holiday: null, schedule },
  { date: "2027-01-07", status: "pending", segments: [{ start: "08:00", end: null, minutes: null }], holiday: null, schedule },
];
const person = (name: string, days = week): ReportRow =>
  ({ internId: name, name, areaName: "Sistemas", active: true, reviewedThrough: "2027-01-06", totals: totalsOf(days), days });
const range = { from: "2027-01-01", to: "2027-01-31" };
const info = { ...range, by: "Eva Núñez", now: new Date("2027-02-01T14:30:00Z") };

async function pagesOf(pdf: Buffer): Promise<string[]> {
  const document = await getDocument({ data: new Uint8Array(pdf) }).promise;
  return Promise.all(Array.from({ length: document.numPages }, async (_, i) => {
    const { items } = await (await document.getPage(i + 1)).getTextContent();
    return items.map((item) => ("str" in item ? item.str : "")).join(" ").replace(/\s+/g, " ");
  }));
}

/** Lo que guarda un archivo de Excel, que es un zip de XML. */
function partsOf(excel: Buffer) {
  const folder = mkdtempSync(join(tmpdir(), "informe-"));
  try {
    writeFileSync(join(folder, "a.xlsx"), excel);
    const read = (part: string) => execFileSync("unzip", ["-p", join(folder, "a.xlsx"), part]).toString();
    return { book: read("xl/workbook.xml"), summary: read("xl/worksheets/sheet1.xml"),
      days: read("xl/worksheets/sheet2.xml"), styles: read("xl/styles.xml"), texts: read("xl/sharedStrings.xml") };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

test("pdf de un grupo: medios días, días completos y horas de planilla", async () => {
  const pages = await pagesOf(await reportPdf([person("Ñuñez Łukasz"), person("Ana")], { ...info, detail: false }));
  expect(pages).toHaveLength(1);
  for (const text of [
    "Planilla de asistencia", "Enero de 2027", "Eva Núñez", "1 de febrero de 2027, 10:30", "Medios días", "Días completos", "Página 1 de 1",
  ]) expect(pages[0]).toContain(text);
  // Medios días, completos, total, no vino, justificado y por revisar.
  expect(pages[0]).toMatch(/Ñuñez Łukasz\s+Sistemas\s+2\s+0\s+8 horas\s+1\s+0\s+1/);
  expect(pages[0]).not.toContain("Firma");
});

test("planilla de un pasante: jornadas, observaciones, total y firmas, sin horas exactas", async () => {
  const blocks = [...schedule.blocks, { startTime: "14:00", endTime: "18:00" }];
  const extra: ReportDay[] = [
    { ...week[0], date: "2027-01-11", halfDays: 2 },
    { ...week[0], date: "2027-01-12", halfDays: 3 },
    { ...week[0], date: "2027-01-16", schedule: null },
    { ...week[0], date: "2027-01-22", schedule: null, holiday: "Estado Plurinacional" },
    { ...week[0], date: "2027-01-25", status: "justified", segments: [] },
  ];
  const [page, ...rest] = await pagesOf(await reportPdf([person("Ana", [...week, ...extra])], { ...info, detail: true }));
  expect(rest).toEqual([]);
  for (const text of [
    /Horario\s+Medio tiempo/, /lunes 4 de enero\s+Medio día\s+4/, /miércoles 6 de enero\s+No vino/, /jueves 7 de enero\s+Por revisar/,
    /lunes 11 de enero\s+Día completo\s+8\s+Se quedó medio día más/, /martes 12 de enero\s+Día y medio\s+12\s+Se quedó un día más/,
    /sábado 16 de enero\s+Medio día\s+4\s+Fuera de su horario/, /viernes 22 de enero\s+Medio día\s+4\s+Feriado: Estado Plurinacional/,
    /lunes 25 de enero\s+Justificado/, /Total\s+5 medios días y 2 días completos\s+36 horas/,
    "Falta revisar 1 día, que no suma todavía.", "Firma del pasante", "Firma y sello del responsable",
  ]) expect(page).toMatch(text);
  expect(page).not.toMatch(/08:|min\b/);
  const full = await pagesOf(await reportPdf([person("Ana", [{ ...week[0], schedule: { ...schedule, blocks } }])], { ...info, detail: true }));
  expect(full[0]).toMatch(/Horario\s+Tiempo completo/);
});

test("un mes de 31 días cabe en una hoja con las firmas", async () => {
  const days = Array.from({ length: 31 }, (_, i) => ({ ...week[0], date: addDays("2027-01-01", i), halfDays: 2 as const }));
  const pages = await pagesOf(await reportPdf([person("Ana", [...days.slice(0, 30), { ...days[30], status: "pending" }])], { ...info, detail: true }));
  expect(pages).toHaveLength(1);
  expect(pages[0]).toContain("Firma del pasante");
});

test("un pdf largo repite el encabezado y no tarda", async () => {
  const days = Array.from({ length: 2000 }, (_, i) => ({ ...week[0], date: addDays("2020-01-01", i) }));
  // Tiempo de procesador, no de reloj: no depende de qué más corra en la máquina.
  const start = process.cpuUsage();
  const pages = await pagesOf(await reportPdf([person("Ana", days)], { ...info, detail: true }));
  const { user, system } = process.cpuUsage(start);
  expect((user + system) / 1000).toBeLessThan(8000);
  expect(pages.length).toBeGreaterThan(20);
  for (const page of pages.slice(1, -1)) expect(page).toContain("Observaciones");
  expect(pages.at(-1)).toContain(`Página ${pages.length} de ${pages.length}`);
}, 30_000);

test("excel: dos hojas, fechas y horas como números, y ningún texto como fórmula", async () => {
  const { book, summary, days, styles, texts } = partsOf(await reportExcel([person("=1+1"), person("Ñuñez Łukasz")], range));
  expect(book).toContain('name="Resumen"');
  expect(book).toContain('name="Días"');
  expect(styles).toContain("[h]:mm");
  expect(styles).toContain("dd/mm/yyyy");
  expect(texts).toContain("=1+1");
  expect(texts).toContain("Ñuñez Łukasz");
  expect(summary + days).not.toContain("<f>");
  // Excel cuenta días desde 1900: 46391 es el 4 de enero de 2027, y 243 minutos son 0.16875 días.
  expect(days).toContain("<v>46391</v>");
  expect(days).toContain(`<v>${243 / 1440}</v>`);
  // Planilla: dos medios días, 8 horas. Las horas exactas solo están en "Días".
  expect(texts).toContain("Total de horas");
  expect(summary).toMatch(/<v>2<\/v>.*<v>0<\/v>.*<v>8<\/v>/);
  expect(summary).not.toContain(`<v>${463 / 1440}</v>`);
  expect(texts).toContain("Medio día");
});

test("pdf y excel usan el mismo azul noche en sus encabezados, con letra blanca", async () => {
  const pdf = await reportPdf([person("Ana")], { ...info, detail: false });
  const page = await (await getDocument({ data: new Uint8Array(pdf) }).promise).getPage(1);
  const { fnArray, argsArray } = await page.getOperatorList();
  const fills = fnArray.flatMap((fn, i) => (fn === OPS.setFillRGBColor ? [String(argsArray[i][0]).toLowerCase()] : []));
  expect(fills).toContain("#101a4a");
  expect(fills).toContain("#ffffff");

  const { styles, summary, days } = partsOf(await reportExcel([person("Ana")], range));
  expect(styles).toMatch(/<fgColor rgb="(FF)?101a4a"/i);
  expect(styles).toMatch(/<color rgb="(FF)?ffffff"/i);
  // Solo la primera fila: los datos siguen en negro sobre blanco.
  const styled = (sheet: string, row: number) => new Set([...sheet.match(new RegExp(`<row r="${row}".*?</row>`))![0].matchAll(/ s="(\d+)"/g)].map((m) => m[1]));
  for (const sheet of [summary, days]) {
    expect(styled(sheet, 1).size).toBe(1);
    expect([...styled(sheet, 2)]).not.toContain([...styled(sheet, 1)][0]);
  }
});

test("sin nadie, ambos lo dicen", async () => {
  expect((await pagesOf(await reportPdf([], { ...info, detail: false })))[0]).toContain("Sin datos en estas fechas.");
  expect(partsOf(await reportExcel([], range)).texts).toContain("Sin datos en estas fechas.");
});
