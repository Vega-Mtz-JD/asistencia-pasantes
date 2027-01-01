import { and, asc, eq, gte, inArray, isNull, lt, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { corrections, interns, marks, reviews, verifications, workdays } from "@/db/schema";
import { isClosed } from "@/lib/day";
import type { LocationResult } from "@/lib/location";
import { dayFigures } from "@/lib/report";
import { laPazDate } from "@/lib/time";
import { isValid } from "./attendance";
import { readDays, type Range } from "./reports";
import { ensureAll } from "./workdays";

/** Cómo va el piloto. A propósito no lleva nombres ni datos de una sola persona. */
export type PilotSummary = {
  people: number;
  /** Días en que alguien vino o se lo esperaba, sin los cerrados como "no vino" o justificados. */
  days: number;
  /** De esos días: con llegada y salida tal como se marcaron. */
  clean: number;
  /** Hizo falta una corrección, aceptada o por resolver. */
  corrected: number;
  /** Sin registro o sin salida. */
  incomplete: number;
  /** Alguien verificó al menos una marca. */
  verified: number;
  /** Marcas hechas con el celular o la computadora. `unknown`: la oficina no estaba configurada. */
  marks: Record<LocationResult | "unknown", number>;
  closed: number;
  open: number;
  /** Días que pasaron hasta la primera decisión que cerró cada día. */
  medianReviewDays: number | null;
};

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Resume las fechas indicadas, hasta ayer. */
export async function pilotSummary(range: Range, now = new Date()): Promise<PilotSummary> {
  const everyone = await db.select({ id: interns.userId }).from(interns);
  await ensureAll(everyone.map((intern) => intern.id), now);
  const all = await readDays(and(
    gte(workdays.date, range.from), lte(workdays.date, range.to), lt(workdays.date, laPazDate(now)),
  ));
  const summary: PilotSummary = {
    people: new Set(all.map((day) => day.internId)).size,
    days: 0, clean: 0, corrected: 0, incomplete: 0, verified: 0,
    marks: { office: 0, far: 0, imprecise: 0, none: 0, unknown: 0 },
    closed: 0, open: 0, medianReviewDays: null,
  };
  if (!all.length) return summary;

  const ids = all.map((day) => day.id);
  const [asked, seen, made, decided] = await Promise.all([
    db.selectDistinct({ id: corrections.workdayId }).from(corrections)
      .where(and(inArray(corrections.workdayId, ids), inArray(corrections.status, ["accepted", "pending"]))),
    db.selectDistinct({ id: marks.workdayId }).from(verifications)
      .innerJoin(marks, eq(marks.id, verifications.markId))
      .where(and(inArray(marks.workdayId, ids), isValid)),
    // También las que después se corrigieron: interesa cómo salió la ubicación.
    db.select({ location: marks.location, total: sql<number>`count(*)::int` }).from(marks)
      .where(and(inArray(marks.workdayId, ids), isNull(marks.correctionId)))
      .groupBy(marks.location),
    db.selectDistinctOn([reviews.workdayId], { id: reviews.workdayId, at: reviews.createdAt }).from(reviews)
      .where(and(inArray(reviews.workdayId, ids), inArray(reviews.decision, ["accept", "absent", "justify"])))
      .orderBy(reviews.workdayId, asc(reviews.createdAt)),
  ]);
  const hadCorrection = new Set(asked.map((row) => row.id));
  const wasVerified = new Set(seen.map((row) => row.id));
  const closedAt = new Map(decided.map((row) => [row.id, row.at]));
  for (const { location, total } of made) summary.marks[location ?? "unknown"] = total;

  const delays: number[] = [];
  for (const day of all) {
    if (isClosed(day.status)) {
      summary.closed += 1;
      const at = closedAt.get(day.id);
      if (at) delays.push(daysBetween(day.date, laPazDate(at)));
    } else summary.open += 1;
    const { kind, missingExit } = dayFigures(day);
    if (kind !== "attended" && kind !== "unrecorded") continue;
    summary.days += 1;
    if (hadCorrection.has(day.id)) summary.corrected += 1;
    else if (kind === "attended" && !missingExit) summary.clean += 1;
    else summary.incomplete += 1;
    if (wasVerified.has(day.id)) summary.verified += 1;
  }
  return { ...summary, medianReviewDays: median(delays) };
}

const MANY = 3;

/** El resumen en texto, para leerlo en la terminal. */
export function describePilot(summary: PilotSummary): string {
  const { people, days, marks: m } = summary;
  if (!people) return "No hay datos en esas fechas.";
  const totalMarks = Object.values(m).reduce((sum, count) => sum + count, 0);
  const part = (count: number, total: number) =>
    total ? `${count} de ${total} (${Math.round((count / total) * 100)} %)` : "sin datos";
  return [
    `Pasantes: ${people}`,
    "",
    "Días en que alguien vino o se lo esperaba, sin contar «no vino» ni justificados:",
    `  Con llegada y salida, sin corregir: ${part(summary.clean, days)}`,
    `  Con una corrección: ${part(summary.corrected, days)}`,
    `  Sin registro o sin salida: ${part(summary.incomplete, days)}`,
    `  Verificados por alguien: ${part(summary.verified, days)}`,
    "",
    "Marcas según la ubicación:",
    `  En oficina: ${part(m.office, totalMarks)}`,
    `  Lejos: ${part(m.far, totalMarks)}`,
    `  Imprecisa: ${part(m.imprecise, totalMarks)}`,
    `  Sin ubicación: ${part(m.none, totalMarks)}`,
    ...(m.unknown ? [`  Sin oficina configurada: ${part(m.unknown, totalMarks)}`] : []),
    "",
    "Revisión:",
    `  Días cerrados: ${part(summary.closed, summary.closed + summary.open)}`,
    `  Tiempo habitual hasta cerrar un día: ${summary.medianReviewDays === null ? "sin datos"
      : summary.medianReviewDays === 1 ? "1 día" : `${String(summary.medianReviewDays).replace(".", ",")} días`}`,
    ...(people < MANY ? ["", "Con tan pocas personas, estos números casi describen a cada una: no los compartas."] : []),
  ].join("\n");
}
