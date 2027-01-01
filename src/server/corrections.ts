import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { corrections, interns, marks, reviews, user, workdays } from "@/db/schema";
import { validateProposed, type Proposed } from "@/lib/correction";
import { isClosed } from "@/lib/day";
import { laPazDate, laPazTime } from "@/lib/time";
import { toSegments, type MarkKind } from "@/lib/workday";
import { isValid, marksOf } from "./attendance";
import { logAudit } from "./audit";
import { UserError, violates } from "./errors";
import { assertAssigned, note, type DayRef } from "./review";
import { sinceOf, syncWorkdays } from "./workdays";

const RELOAD = "Recarga la página e intenta de nuevo.";
const ALREADY_ASKED = "Ya pediste una corrección para este día.";
const RESOLVED = "Esta corrección ya se resolvió.";

function readNote(text: string): string | null {
  const parsed = note.safeParse(text);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  return parsed.data;
}

/** Guarda la respuesta en la última observación y pasa el día a "Respondido". */
async function answer(tx: Tx, day: { id: string; version: number }, text: string | null, now: Date) {
  const [last] = await tx
    .select({ id: reviews.id })
    .from(reviews)
    .where(and(eq(reviews.workdayId, day.id), eq(reviews.decision, "observe")))
    .orderBy(desc(reviews.createdAt))
    .limit(1);
  await tx.update(reviews).set({ response: text, respondedAt: now }).where(eq(reviews.id, last.id));
  await tx
    .update(workdays).set({ status: "answered", version: day.version + 1 }).where(eq(workdays.id, day.id));
}

/** Responde una observación. Con `null`, la persona dice que es correcto. */
export async function respond(
  internId: string,
  ref: DayRef,
  text: string | null,
  now = new Date(),
): Promise<void> {
  const response = text === null ? null : readNote(text);
  if (text !== null && !response) throw new UserError("Escribe tu respuesta.");
  await db.transaction(async (tx) => {
    const [day] = await tx
      .select().from(workdays)
      .where(and(eq(workdays.id, ref.id), eq(workdays.internId, internId)))
      .for("no key update");
    if (day?.status !== "observed") throw new UserError("Este día ya no espera una respuesta.");
    if (day.version !== ref.version) throw new UserError("Este día cambió. Recarga la página.");
    await answer(tx, day, response, now);
    await logAudit(tx, {
      actorId: internId, action: "workday.respond", entity: "workday", entityId: day.id,
      before: { status: day.status }, after: { status: "answered", response },
    });
  });
}

const request = z.object({
  date: z.iso.date(),
  proposed: z.array(z.object({ start: z.string(), end: z.string().nullable() })).max(50),
});

/**
 * Propone cómo debió quedar un día que ya terminó. `version` es la del día que la persona
 * tenía en pantalla, o null si no había registro.
 */
export async function requestCorrection(
  internId: string,
  date: string,
  input: { proposed: Proposed; reason: string; version: number | null },
  now = new Date(),
): Promise<void> {
  const parsed = request.safeParse({ date, proposed: input.proposed });
  if (!parsed.success) throw new UserError(RELOAD);
  const { proposed } = parsed.data;
  const today = laPazDate(now);
  if (date === today) throw new UserError("Podrás corregir este día desde mañana.");
  if (date > today) throw new UserError("Ese día todavía no llega.");
  const reason = readNote(input.reason);
  if (!reason) throw new UserError("Escribe el motivo.");

  try {
    await db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ createdAt: user.createdAt, start: interns.startDate })
        .from(interns)
        .innerJoin(user, eq(user.id, interns.userId))
        .where(eq(interns.userId, internId));
      if (!owner) throw new UserError("Faltan datos en tu cuenta. Pide al administrador que los complete.");
      if (date < sinceOf(owner.start, owner.createdAt)) throw new UserError("Ese día es anterior a tu pasantía.");
      // Primero con su horario; si no se lo esperaba ese día, sin él.
      await syncWorkdays(tx, internId, now);
      const added = await tx
        .insert(workdays).values({ internId, date }).onConflictDoNothing().returning({ id: workdays.id });
      const [day] = await tx
        .select().from(workdays)
        .where(and(eq(workdays.internId, internId), eq(workdays.date, date)))
        .for("no key update");
      if (isClosed(day.status))
        throw new UserError("Este día ya está cerrado. Si hay un error, habla con tu supervisor.");
      if (await tx.$count(corrections, and(eq(corrections.workdayId, day.id), eq(corrections.status, "pending"))))
        throw new UserError(ALREADY_ASKED);

      // Podría haber una pregunta nueva que no vio: no se responde por ella.
      if (!added.length && day.version !== input.version)
        throw new UserError("Este día cambió mientras escribías. Revísalo y envía de nuevo.");

      const current = toSegments(await marksOf(tx, internId, date));
      const problem = validateProposed(proposed, current);
      if (problem) throw new UserError(problem);

      const [created] = await tx
        .insert(corrections)
        .values({ workdayId: day.id, proposed, reason, createdAt: now })
        .returning({ id: corrections.id });
      if (day.status === "observed") await answer(tx, day, reason, now);
      else
        await tx.update(workdays).set({ version: day.version + 1 }).where(eq(workdays.id, day.id));
      await logAudit(tx, {
        actorId: internId, action: "correction.request", entity: "correction", entityId: created.id,
        before: current.map(({ start, end }) => ({ start, end })), after: { date, proposed, reason },
      });
    });
  } catch (error) {
    if (violates(error, "unique")) throw new UserError(ALREADY_ASKED);
    throw error;
  }
}

/** Anula las marcas que sobran y agrega las que faltan. La que no cambia sigue siendo la misma. */
async function apply(tx: Tx, correctionId: string, day: { id: string; date: string }, proposed: Proposed) {
  const current = await tx
    .select({ id: marks.id, kind: marks.kind, at: marks.markedAt })
    .from(marks)
    .where(and(eq(marks.workdayId, day.id), isValid))
    .orderBy(asc(marks.markedAt));
  const wanted = new Map<string, { kind: MarkKind; time: string }>();
  const want = (kind: MarkKind, time: string) => wanted.set(`${kind} ${time}`, { kind, time });
  for (const { start, end } of proposed) {
    want("in", start);
    if (end) want("out", end);
  }
  for (const { id, kind, at } of current)
    if (!wanted.delete(`${kind} ${laPazTime(at)}`))
      await tx.update(marks).set({ voidedBy: correctionId }).where(eq(marks.id, id));
  for (const { kind, time } of wanted.values())
    await tx.insert(marks).values({
      workdayId: day.id, kind, markedAt: new Date(`${day.date}T${time}:00-04:00`),
      requestId: crypto.randomUUID(), correctionId,
    });
}

/** El supervisor acepta o rechaza una corrección. El día queda abierto para su revisión. */
export async function decideCorrection(
  supervisorId: string,
  correctionId: string,
  input: { accept: boolean; comment?: string },
  now = new Date(),
): Promise<void> {
  const comment = readNote(input.comment ?? "");
  await db.transaction(async (tx) => {
    const [found] = await tx
      .select({ workdayId: corrections.workdayId, internId: workdays.internId })
      .from(corrections)
      .innerJoin(workdays, eq(workdays.id, corrections.workdayId))
      .where(eq(corrections.id, correctionId));
    if (!found) throw new UserError(RESOLVED);
    await assertAssigned(tx, supervisorId, found.internId);
    const [day] = await tx
      .select().from(workdays).where(eq(workdays.id, found.workdayId)).for("no key update");
    const status = input.accept ? "accepted" : "rejected";
    const [correction] = await tx
      .update(corrections)
      .set({ status, comment, decidedBy: supervisorId, decidedAt: now })
      .where(and(eq(corrections.id, correctionId), eq(corrections.status, "pending")))
      .returning();
    if (!correction) throw new UserError(RESOLVED);
    if (input.accept) await apply(tx, correctionId, day, correction.proposed);
    await tx.update(workdays).set({ version: day.version + 1 }).where(eq(workdays.id, day.id));
    await logAudit(tx, {
      actorId: supervisorId, action: input.accept ? "correction.accept" : "correction.reject",
      entity: "correction", entityId: correctionId, after: { status, comment },
    });
  });
}

/** El pasante retira lo que pidió, mientras nadie lo resolvió. Queda guardado. */
export async function withdrawCorrection(internId: string, correctionId: string, now = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    const [day] = await tx
      .select({ id: workdays.id, version: workdays.version })
      .from(workdays)
      .innerJoin(corrections, eq(corrections.workdayId, workdays.id))
      .where(and(eq(corrections.id, correctionId), eq(workdays.internId, internId)))
      // Solo el día, como al resolverla: así no se cruzan.
      .for("no key update", { of: workdays });
    const [withdrawn] = day ? await tx
      .update(corrections)
      .set({ status: "withdrawn", decidedAt: now })
      .where(and(eq(corrections.id, correctionId), eq(corrections.status, "pending")))
      .returning({ id: corrections.id }) : [];
    if (!withdrawn) throw new UserError(RESOLVED);
    await tx.update(workdays).set({ version: day.version + 1 }).where(eq(workdays.id, day.id));
    await logAudit(tx, {
      actorId: internId, action: "correction.withdraw", entity: "correction", entityId: correctionId,
      before: { status: "pending" }, after: { status: "withdrawn" },
    });
  });
}
