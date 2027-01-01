import { and, asc, desc, eq, getTableColumns, inArray, isNull, lt, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db, type Db, type Tx } from "@/db";
import { areas, corrections, holidays, interns, reviews, user, workdays } from "@/db/schema";
import type { Proposed } from "@/lib/correction";
import {
  allowedDecisions, awaitsCorrection, canAcceptAll, countsHours, DECISION_RESULT, DECISIONS, isClosed, REASONS, reviewedThrough,
  type CorrectionStatus, type DaySchedule, type Decision, type Reason, type ReviewStatus,
} from "@/lib/day";
import { HALVES, isUsual, suggestHalves, type Halves } from "@/lib/shift";
import { laPazDate, weekdayOf } from "@/lib/time";
import { minutesOf, toSegments, type Segment } from "@/lib/workday";
import { applyCorrection } from "./apply-correction";
import { marksByDay, type MarkView } from "./attendance";
import { logAudit } from "./audit";
import { UserError } from "./errors";
import { getIntern } from "./organization";
import { ensureAll, ensureWorkdays, hasPendingCorrection, isVisible, sinceOf, earlierSchedules } from "./workdays";

/** Un día y la versión que la persona tenía en pantalla. */
export type DayRef = { id: string; version: number };
/** Con cuántos medios días se acepta. Sin eso vale la sugerencia. */
export type DayChoice = DayRef & { halfDays?: Halves | null };

export type ReviewDay = DayRef & {
  internId: string;
  date: string;
  status: ReviewStatus;
  segments: Segment[];
  marks: MarkView[];
  minutes: number;
  /** Horario de ese día. Vacío si no se lo esperaba. */
  schedule: DaySchedule["blocks"];
  description: string | null;
  /** Medios días que sugiere lo trabajado, o lo enviado si espera respuesta. Nulo sin horas. */
  suggested: Halves | null;
  /** Medios días que suma en la planilla. Nulo si no está aceptado. */
  halfDays: Halves | null;
  /** Esas mismas horas coinciden con su horario. */
  usual: boolean;
  /** Tiene marcas y la última es una salida. */
  complete: boolean;
  lastReview: {
    decision: Decision;
    reason: Reason | null;
    comment: string | null;
    response: string | null;
    respondedAt: Date | null;
    by: string;
  } | null;
  /** La última que pidió el pasante. */
  correction: {
    id: string;
    proposed: Proposed;
    reason: string;
    /** Qué hizo ese día, si lo cambió. Vacío si lo borró. */
    description: string | null;
    status: CorrectionStatus;
    comment: string | null;
  } | null;
  /** Alguna corrección cambió sus marcas. */
  corrected: boolean;
  /** Todo lo que tiene lo escribió después: ninguna marca se hizo ese día. */
  filledLater: boolean;
  /** Nombre del feriado, si lo es. */
  holiday: string | null;
  /** Si entra en la revisión. Un domingo sin marcas puede existir solo por algo que el pasante retiró. */
  visible: boolean;
};

const CHANGED = "Un día cambió mientras lo revisabas. Mira la lista de nuevo.";
const RELOAD = "Recarga la página e intenta de nuevo.";

/** Si el supervisor tiene asignado al pasante de la fila, directamente o por su área. */
const assignedTo = (supervisorId: string) => sql`exists (
  select 1 from assignments join "user" on "user".id = assignments.assignee_id
  where assignments.assignee_id = ${supervisorId}
    and "user".role = 'supervisor' and "user".active
    and (assignments.intern_id = interns.user_id or assignments.area_id = interns.area_id)
)`;

/** Si ese día alguien marcó de verdad, aunque después se corrigiera. */
const wasMarked = sql<boolean>`exists (
  select 1 from marks where marks.workday_id = workdays.id and marks.correction_id is null
)`;

export async function assertAssigned(from: Db | Tx, supervisorId: string, internId: string): Promise<void> {
  if (!(await from.$count(interns, and(eq(interns.userId, internId), assignedTo(supervisorId)))))
    throw new UserError("Este pasante ya no está asignado a ti.");
}

const minutesIn = (proposed: Proposed) =>
  proposed.reduce((sum, { start, end }) => sum + (end ? minutesOf(end) - minutesOf(start) : 0), 0);

/** Días con lo necesario para mostrarlos o decidir, en orden. */
export async function loadDays(from: Db | Tx, where: SQL | undefined): Promise<ReviewDay[]> {
  const rows = await from
    .select({ ...getTableColumns(workdays), holiday: holidays.name, visible: isVisible, marked: wasMarked })
    .from(workdays)
    .innerJoin(interns, eq(interns.userId, workdays.internId))
    .leftJoin(holidays, eq(holidays.date, workdays.date))
    .where(where)
    .orderBy(asc(workdays.date));
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const marks = await marksByDay(from, ids);
  const last = await from
    .selectDistinctOn([reviews.workdayId], {
      workdayId: reviews.workdayId, decision: reviews.decision, reason: reviews.reason,
      comment: reviews.comment, response: reviews.response,
      respondedAt: reviews.respondedAt, by: user.name,
    })
    .from(reviews)
    .innerJoin(user, eq(user.id, reviews.supervisorId))
    .where(inArray(reviews.workdayId, ids))
    .orderBy(reviews.workdayId, desc(reviews.createdAt));
  const lastReviews = new Map(last.map(({ workdayId, ...review }) => [workdayId, review]));

  const asked = await from
    .select({
      workdayId: corrections.workdayId, id: corrections.id, proposed: corrections.proposed,
      reason: corrections.reason, description: corrections.description, status: corrections.status, comment: corrections.comment,
    })
    .from(corrections)
    .where(inArray(corrections.workdayId, ids))
    .orderBy(asc(corrections.createdAt));
  const lastCorrections = new Map(asked.map(({ workdayId, ...correction }) => [workdayId, correction]));
  const corrected = new Set(asked.filter((c) => c.status === "accepted").map((c) => c.workdayId));

  // Lo que envió de antes de tener cuenta se compara con su horario actual.
  const sentEarly = rows.filter((row) => !row.schedule
    && (row.status !== "pending" || lastCorrections.get(row.id)?.status === "pending"));
  for (const [internId, days] of Map.groupBy(sentEarly, (row) => row.internId)) {
    const scheduleOn = await earlierSchedules(from, internId);
    for (const row of days) row.schedule = scheduleOn(row.date);
  }

  return rows.map(({ id, internId, marked, version, date, status, schedule, description, holiday, visible, halfDays }) => {
    const own = marks.get(id) ?? [];
    const segments = toSegments(own);
    const worked = segments.reduce((sum, segment) => sum + (segment.minutes ?? 0), 0);
    const correction = lastCorrections.get(id) ?? null;
    const sent = correction?.status === "pending" ? correction.proposed : null;
    const toDecide = sent ? minutesIn(sent) : worked;
    const suggested = (sent ?? segments).length ? suggestHalves(toDecide) : null;
    return {
      id, internId, version, date, status, segments, marks: own, description, holiday, visible,
      minutes: countsHours(status) ? worked : 0,
      suggested,
      // Los días aceptados antes de que se guardara usan la sugerencia.
      halfDays: status === "accepted" ? halfDays ?? suggested : null,
      usual: isUsual(toDecide, holiday ? [] : schedule?.blocks ?? []),
      schedule: schedule?.blocks ?? [],
      complete: segments.length > 0 && segments.at(-1)!.end !== null,
      lastReview: lastReviews.get(id) ?? null,
      correction,
      filledLater: !marked && (own.length > 0 || correction?.status === "pending"),
      corrected: corrected.has(id),
    };
  });
}

/** Un día del propio pasante: null si la fecha no existe, no llega o es anterior a su pasantía. */
export async function getOwnDay(
  internId: string,
  date: string,
  now = new Date(),
): Promise<{ day: ReviewDay | null; isToday: boolean } | null> {
  const today = laPazDate(now);
  if (!z.iso.date().safeParse(date).success || date > today) return null;
  const [owner] = await db
    .select({ createdAt: user.createdAt, start: interns.startDate })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .where(eq(interns.userId, internId));
  if (!owner || date < sinceOf(owner.start, owner.createdAt)) return null;
  await ensureWorkdays(internId, now);
  const [day] = await loadDays(db, and(eq(workdays.internId, internId), eq(workdays.date, date)));
  const isToday = date === today;
  // El horario se guarda con el día recién cuando termina: hoy vale el actual.
  if (day && isToday)
    day.schedule = ((await getIntern(internId))?.schedule ?? [])
      .filter((block) => block.weekday === weekdayOf(date))
      .map(({ startTime, endTime }) => ({ startTime, endTime }));
  return { day: day ?? null, isToday };
}

/** Pasantes asignados y cuánto falta revisar de cada uno. Primero los que respondieron. */
export async function listReviewable(
  supervisorId: string,
  now = new Date(),
): Promise<{
  internId: string; name: string; areaName: string;
  pending: number; answered: number; reviewedThrough: string | null;
}[]> {
  const people = await db
    .select({ internId: interns.userId, name: user.name, areaName: areas.name, active: user.active })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .innerJoin(areas, eq(areas.id, interns.areaId))
    .where(assignedTo(supervisorId))
    .orderBy(asc(user.name));
  if (!people.length) return [];
  await ensureAll(people.map((person) => person.internId), now);

  const rows = await db
    .select({ internId: workdays.internId, date: workdays.date, status: workdays.status, asks: hasPendingCorrection })
    .from(workdays)
    .innerJoin(interns, eq(interns.userId, workdays.internId))
    .where(and(
      inArray(workdays.internId, people.map((person) => person.internId)),
      lt(workdays.date, laPazDate(now)), isVisible,
    ))
    .orderBy(asc(workdays.date));
  const byIntern = Map.groupBy(rows, (row) => row.internId);

  return people
    .map(({ active, ...person }) => {
      const days = byIntern.get(person.internId) ?? [];
      return {
        ...person, active,
        pending: days.filter((day) => !isClosed(day.status)).length,
        answered: days.filter((day) => day.status === "answered" || day.asks).length,
        reviewedThrough: reviewedThrough(days),
      };
    })
    // Quien ya se fue aparece solo mientras le falten días por cerrar.
    .filter((person) => person.active || person.pending > 0)
    .map(({ internId, name, areaName, pending, answered, reviewedThrough }) =>
      ({ internId, name, areaName, pending, answered, reviewedThrough }))
    .sort((a, b) => Number(b.answered > 0) - Number(a.answered > 0) || Number(b.pending > 0) - Number(a.pending > 0));
}

/** Días sin cerrar de un pasante, o todos los de un mes. Null si no está asignado. */
export async function getReview(
  supervisorId: string,
  internId: string,
  month?: string,
  now = new Date(),
): Promise<{ name: string; days: ReviewDay[]; reviewedThrough: string | null } | null> {
  const [intern] = await db
    .select({ name: user.name })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .where(and(eq(interns.userId, internId), assignedTo(supervisorId)));
  if (!intern) return null;
  await ensureWorkdays(internId, now);

  const past = and(eq(workdays.internId, internId), lt(workdays.date, laPazDate(now)), isVisible);
  const all = await db
    .select({ date: workdays.date, status: workdays.status })
    .from(workdays)
    .innerJoin(interns, eq(interns.userId, workdays.internId))
    .where(past)
    .orderBy(asc(workdays.date));
  const days = await loadDays(
    db,
    month
      ? and(past, sql`to_char(${workdays.date}, 'YYYY-MM') = ${month}`)
      : and(past, inArray(workdays.status, ["pending", "observed", "answered"])),
  );
  return { ...intern, days, reviewedThrough: reviewedThrough(all) };
}

const refsInput = z.array(z.object({
  id: z.string(), version: z.int(), halfDays: z.literal(HALVES).nullish(),
})).max(1000);

/** Bloquea los días enviados que todavía son de ese pasante, ya pasaron y se muestran. */
async function lockDays(tx: Tx, internId: string, refs: DayChoice[], now: Date) {
  const parsed = refsInput.safeParse(refs);
  if (!parsed.success) throw new UserError(RELOAD);
  const versions = new Map(parsed.data.map(({ id, version }) => [id, version]));
  const chosen = new Map(parsed.data.map(({ id, halfDays }) => [id, halfDays]));
  if (!versions.size) return { versions, chosen, days: [] };
  const mine = and(
    eq(workdays.internId, internId), inArray(workdays.id, [...versions.keys()]),
    lt(workdays.date, laPazDate(now)),
  );
  // En orden de fecha, para que dos supervisores no se esperen mutuamente.
  await tx.select({ id: workdays.id }).from(workdays).where(mine).orderBy(asc(workdays.date)).for("no key update");
  return { versions, chosen, days: await loadDays(tx, and(mine, isVisible)) };
}

/** Los días anteriores a que el sistema lo conociera no tienen horario: se guarda al decidirlos. */
async function saveSchedules(tx: Tx, internId: string, days: ReviewDay[]): Promise<void> {
  const scheduleOn = await earlierSchedules(tx, internId);
  for (const { id, date } of days) {
    const schedule = scheduleOn(date);
    if (schedule) await tx.update(workdays).set({ schedule }).where(and(eq(workdays.id, id), isNull(workdays.schedule)));
  }
}

/** Cierra lo que envió el pasante junto con la decisión del día. */
async function resolveCorrection(
  tx: Tx, supervisorId: string, day: ReviewDay, { accept, comment }: { accept: boolean; comment: string | null }, now: Date,
): Promise<void> {
  const { id, proposed, description } = day.correction!;
  const status = accept ? "accepted" : "rejected";
  await tx
    .update(corrections).set({ status, comment, decidedBy: supervisorId, decidedAt: now }).where(eq(corrections.id, id));
  if (accept) {
    await applyCorrection(tx, id, day, proposed);
    if (description !== null) await tx.update(workdays).set({ description: description || null }).where(eq(workdays.id, day.id));
  }
  await logAudit(tx, {
    actorId: supervisorId, action: accept ? "correction.accept" : "correction.reject",
    entity: "correction", entityId: id, before: { description: day.description }, after: { status, comment, description },
  });
}

async function record(
  tx: Tx, supervisorId: string, days: ReviewDay[],
  input: { decision: Decision; reason?: Reason | null; comment?: string | null }, now: Date,
  chosen: Map<string, Halves | null | undefined> = new Map(),
): Promise<void> {
  const { decision, reason = null, comment = null } = input;
  const status = DECISION_RESULT[decision];
  for (const day of days) {
    const halfDays = decision === "accept" ? chosen.get(day.id) ?? day.suggested : null;
    await tx
      .update(workdays).set({ status, halfDays, version: day.version + 1 }).where(eq(workdays.id, day.id));
    await tx
      .insert(reviews).values({ workdayId: day.id, supervisorId, decision, reason, comment, createdAt: now });
    await logAudit(tx, {
      actorId: supervisorId, action: `workday.${decision}`, entity: "workday", entityId: day.id,
      before: { status: day.status }, after: { status, reason, comment, ...(decision === "accept" && { halfDays, suggested: day.suggested }) },
    });
  }
}

/**
 * Acepta los días completos que la persona vio. Los que tienen dudas quedan a la vista;
 * los que cambiaron mientras tanto se cuentan aparte.
 */
export async function acceptAll(
  supervisorId: string,
  internId: string,
  seen: DayRef[],
  now = new Date(),
): Promise<{ accepted: number; changed: number }> {
  return db.transaction(async (tx) => {
    await assertAssigned(tx, supervisorId, internId);
    const { versions, days } = await lockDays(tx, internId, seen, now);
    const same = days.filter((day) => versions.get(day.id) === day.version);
    const ready = same.filter(canAcceptAll);
    await record(tx, supervisorId, ready, { decision: "accept" }, now);
    return { accepted: ready.length, changed: versions.size - same.length };
  });
}

/** Texto opcional de hasta 500 caracteres. Vacío es null. */
export const note = z
  .string(RELOAD)
  // Los formularios envían \r\n: la persona ve y cuenta un solo carácter.
  .transform((text) => text.replace(/\r\n/g, "\n").trim() || null)
  .refine((text) => !text || text.length <= 500, "Usa como máximo 500 caracteres.");

const decisionInput = z.object({
  decision: z.enum(DECISIONS, RELOAD),
  reason: z.enum(REASONS, "Elige un motivo.").optional(),
  comment: note.optional(),
});

/**
 * Una decisión para uno o varios días. Se aplica a todos o a ninguno. Si el pasante envió cómo
 * debió quedar un día, aceptar lo aplica y cierra; pedir corrección se lo devuelve con un comentario.
 */
export async function decide(
  supervisorId: string,
  internId: string,
  refs: DayChoice[],
  input: { decision: Decision; reason?: Reason; comment?: string },
  now = new Date(),
): Promise<void> {
  const parsed = decisionInput.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  const { decision, comment } = parsed.data;
  const reason = decision === "observe" ? parsed.data.reason : undefined;
  if (decision === "observe" && !reason) throw new UserError("Elige un motivo.");
  if ((decision === "reopen" || reason === "other") && !comment)
    throw new UserError("Escribe un comentario.");

  await db.transaction(async (tx) => {
    await assertAssigned(tx, supervisorId, internId);
    const { versions, chosen, days } = await lockDays(tx, internId, refs, now);
    if (!versions.size) throw new UserError("Elige al menos un día.");
    if (days.length !== versions.size || days.some((day) => versions.get(day.id) !== day.version))
      throw new UserError(CHANGED);
    if (!days.every((day) => allowedDecisions(day.status, { hasMarks: day.marks.length > 0, asks: awaitsCorrection(day) }).includes(decision)))
      throw new UserError("Esa opción no corresponde a todos los días elegidos.");
    const sent = days.filter(awaitsCorrection);
    if (sent.length && decision === "observe" && !comment) throw new UserError("Escribe qué debe corregir.");
    await saveSchedules(tx, internId, days);
    for (const day of sent)
      await resolveCorrection(tx, supervisorId, day, { accept: decision === "accept", comment: comment ?? null }, now);
    // Aceptar que ese día no hubo horas es cerrarlo sin asistencia.
    const empty = decision === "accept" ? sent.filter((day) => !day.correction!.proposed.length) : [];
    const rest = days.filter((day) => !empty.includes(day));
    await record(tx, supervisorId, rest, { decision, reason, comment }, now, chosen);
    await record(tx, supervisorId, empty, { decision: "absent", comment }, now);
  });
}
