import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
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

test("pdf de un grupo: un resumen con los mismos números", async () => {
  const pages = await pagesOf(await reportPdf([person("Ñuñez Łukasz"), person("Ana")], { ...info, detail: false }));
  expect(pages).toHaveLength(1);
  for (const text of [
    "Informe de asistencia", "1 de enero de 2027", "31 de enero de 2027", "Eva Núñez", "1 de febrero de 2027, 10:30",
    "Ñuñez Łukasz", "7 h 43 min", "−4 h 17 min", "1 (20 min)", "Página 1 de 1",
  ]) expect(pages[0]).toContain(text);
  expect(pages[0]).not.toContain("Firma");
});

test("pdf de un pasante: agrega sus días y el espacio para firmar", async () => {
  const [page] = await pagesOf(await reportPdf([person("Ana")], { ...info, detail: true }));
  for (const text of ["lunes 4 de enero", "08:02 a 12:05", "4 h 3 min", "08:00 sin salida", "No vino", "Por revisar", "Firma y sello"])
    expect(page).toContain(text);
  // "Sin registro" es solo el total de días sin revisar: el 6 ya está cerrado.
  expect(page).toMatch(/miércoles 6 de enero\s+Sin marcas\s+No vino/);
});

test("un pdf largo repite el encabezado y no tarda", async () => {
  const days = Array.from({ length: 2000 }, (_, i) => ({ ...week[0], date: addDays("2020-01-01", i) }));
  // Tiempo de procesador, no de reloj: no depende de qué más corra en la máquina.
  const start = process.cpuUsage();
  const pages = await pagesOf(await reportPdf([person("Ana", days)], { ...info, detail: true }));
  const { user, system } = process.cpuUsage(start);
  expect((user + system) / 1000).toBeLessThan(8000);
  expect(pages.length).toBeGreaterThan(20);
  for (const page of pages.slice(1, -1)) expect(page).toContain("Atraso");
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
  expect(summary).toContain(`<v>${463 / 1440}</v>`);
  expect(summary).toContain("<v>-4.28</v>");
});

test("sin nadie, ambos lo dicen", async () => {
  expect((await pagesOf(await reportPdf([], { ...info, detail: false })))[0]).toContain("Sin datos en estas fechas.");
  expect(partsOf(await reportExcel([], range)).texts).toContain("Sin datos en estas fechas.");
});
