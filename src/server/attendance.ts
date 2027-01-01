import { and, asc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Db, type Tx } from "@/db";
import { holidays, interns, marks, user, workdays } from "@/db/schema";
import type { CorrectionStatus } from "@/lib/day";
import { locateMark, type LocationResult } from "@/lib/location";
import { suggestHalves, type Halves } from "@/lib/shift";
import { laPazDate, laPazTime } from "@/lib/time";
import { MARK_KINDS, monthDays, type Day, type Mark, type MarkKind } from "@/lib/workday";
import { UserError, violates } from "./errors";
import { getOffice } from "./office";
import { getIntern } from "./organization";
import { isOfficeNetwork } from "./request-info";
import { ensureWorkdays } from "./workdays";

export type MarkView = Mark & {
  location: LocationResult | null;
  officeNetwork: boolean | null;
  /** Deja que el celular reconozca una marca cuya respuesta se perdió. */
  requestId: string;
  /** Nombres de quienes la confirmaron, en orden. */
  verifiedBy: string[];
};

const view = {
  kind: marks.kind, at: marks.markedAt, location: marks.location, officeNetwork: marks.officeNetwork,
  requestId: marks.requestId,
  // Nombres completos a mano: Drizzle los acorta y dentro de la subconsulta serían ambiguos.
  verifiedBy: sql<string[]>`array(
    select "user".name from verifications join "user" on "user".id = verifications.verifier_id
    where verifications.mark_id = "marks"."id" order by verifications.verified_at
  )`,
};

/** Las marcas anuladas por una corrección se guardan, pero ya no cuentan. */
export const isValid = isNull(marks.voidedBy);

const RELOAD = "Recarga la página e intenta de nuevo.";
const KIND_NAMES: Record<MarkKind, string> = { in: "llegada", out: "salida" };
/** Un toque doble no convierte la llegada en salida. */
const PAUSE = 60_000;

const request = z.object({ kind: z.enum(MARK_KINDS), requestId: z.uuid() });
const positionInput = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0),
});

/** Marcas de varios días, agrupadas por día. */
export async function marksByDay(from: Db | Tx, workdayIds: string[]): Promise<Map<string, MarkView[]>> {
  const rows = await from
    .select({ workdayId: marks.workdayId, ...view })
    .from(marks)
    .where(and(inArray(marks.workdayId, workdayIds), isValid))
    .orderBy(asc(marks.markedAt));
  const days = new Map<string, MarkView[]>();
  for (const { workdayId, ...row } of rows) days.set(workdayId, [...(days.get(workdayId) ?? []), row]);
  return days;
}

export const marksOf = (from: Db | Tx, internId: string, date: string): Promise<MarkView[]> =>
  from
    .select(view)
    .from(marks)
    .innerJoin(workdays, eq(workdays.id, marks.workdayId))
    .where(and(eq(workdays.internId, internId), eq(workdays.date, date), isValid))
    .orderBy(asc(marks.markedAt));

const nextKind = (today: MarkView[]): MarkKind => (today.at(-1)?.kind === "in" ? "out" : "in");

/** Registra una llegada o salida con la hora del servidor. Ninguna pista impide marcar. */
export async function mark(
  internId: string,
  input: {
    kind: MarkKind;
    requestId: string;
    /** Sin comprobar: viene del celular. */
    position: unknown;
    ip: string | null;
    deviceId: string;
  },
  now = new Date(),
): Promise<MarkView> {
  const parsed = request.safeParse(input);
  if (!parsed.success) throw new UserError(RELOAD);
  const { kind, requestId } = parsed.data;
  const date = laPazDate(now);

  const office = await getOffice();
  const place = office && locateMark(office, positionInput.safeParse(input.position).data ?? null);

  try {
    return await db.transaction(async (tx) => {
      // El bloqueo pone en fila las marcas del mismo pasante.
      const [intern] = await tx
        .select({ id: interns.userId }).from(interns).where(eq(interns.userId, internId)).for("no key update");
      if (!intern)
        throw new UserError("Faltan datos en tu cuenta. Pide al administrador que los complete.");

      const [sent] = await tx
        .select(view)
        .from(marks)
        .innerJoin(workdays, eq(workdays.id, marks.workdayId))
        .where(and(eq(marks.requestId, requestId), eq(workdays.internId, internId)));
      if (sent) return sent;

      const today = await marksOf(tx, internId, date);
      const last = today.at(-1);
      if (kind !== nextKind(today))
        throw new UserError(
          last
            ? `Ya marcaste tu ${KIND_NAMES[kind]} a las ${laPazTime(last.at)}.`
            : "Hoy todavía no marcaste tu llegada.",
        );
      if (last && now.getTime() - last.at.getTime() < PAUSE)
        throw new UserError(
          `Acabas de marcar tu ${KIND_NAMES[last.kind]}. Espera un minuto para marcar la ${KIND_NAMES[kind]}.`,
        );

      await tx.insert(workdays).values({ internId, date }).onConflictDoNothing();
      const [day] = await tx
        .select({ id: workdays.id })
        .from(workdays)
        .where(and(eq(workdays.internId, internId), eq(workdays.date, date)));
      const [created] = await tx
        .insert(marks)
        .values({
          workdayId: day.id, kind, markedAt: now, requestId, deviceId: input.deviceId,
          location: place?.result, distanceMeters: place?.distanceMeters,
          accuracyMeters: place?.accuracyMeters,
          officeNetwork: isOfficeNetwork(input.ip, office?.networks ?? []),
        })
        .returning(view);
      return created;
    });
  } catch (error) {
    if (violates(error, "unique")) throw new UserError(RELOAD);
    throw error;
  }
}

/** Lo que el pasante ve hoy, o null si el administrador no completó sus datos. */
export async function getToday(
  internId: string,
  now = new Date(),
): Promise<{ next: MarkKind; marks: MarkView[]; description: string | null } | null> {
  if (!(await db.$count(interns, eq(interns.userId, internId)))) return null;
  const date = laPazDate(now);
  const today = await marksOf(db, internId, date);
  const [day] = await db
    .select({ description: workdays.description })
    .from(workdays)
    .where(and(eq(workdays.internId, internId), eq(workdays.date, date)));
  return { next: nextKind(today), marks: today, description: day?.description ?? null };
}

/** Días por los que preguntó un supervisor y siguen sin respuesta, del más antiguo al más nuevo. */
export const getQuestions = async (internId: string): Promise<string[]> =>
  (await db
    .select({ date: workdays.date })
    .from(workdays)
    .where(and(eq(workdays.internId, internId), eq(workdays.status, "observed")))
    .orderBy(asc(workdays.date))).map((day) => day.date);

/** Guarda qué hizo hoy el pasante. Un texto vacío lo borra. */
export async function setDescription(
  internId: string,
  text: string,
  /** El día que la persona tiene en pantalla. */
  date: string,
  now = new Date(),
): Promise<void> {
  if (date !== laPazDate(now)) throw new UserError("Ya es otro día. Recarga la página.");
  // Los formularios envían \r\n: la persona ve y cuenta un solo carácter.
  const description = text.replace(/\r\n/g, "\n").trim() || null;
  if (description && description.length > 500) throw new UserError("Usa como máximo 500 caracteres.");
  const [day] = await db
    .update(workdays)
    .set({ description })
    .where(and(eq(workdays.internId, internId), eq(workdays.date, date)))
    .returning({ id: workdays.id });
  if (!day) throw new UserError("Marca tu llegada antes de escribir.");
}

/** Días de un mes AAAA-MM y sus minutos, o null si faltan los datos del pasante. */
export async function getMonth(
  internId: string,
  month: string,
  now = new Date(),
): Promise<{
  /** Desde cuándo tiene cuenta, AAAA-MM-DD. */
  since: string;
  days: (Day & { description: string | null; correction: CorrectionStatus | null; corrected: boolean; halfDays: Halves | null })[];
  minutes: number;
} | null> {
  const intern = await getIntern(internId);
  if (!intern) return null;
  await ensureWorkdays(internId, now);
  const [owner] = await db
    .select({ createdAt: user.createdAt }).from(user).where(eq(user.id, internId));
  // Nadie debe ver vacíos de antes de que el sistema lo conociera.
  const created = laPazDate(owner.createdAt);
  const from = intern.startDate > created ? intern.startDate : created;

  const [year, number] = month.split("-").map(Number);
  const first = `${month}-01`;
  const last = new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
  const inMonth = and(
    eq(workdays.internId, internId), gte(workdays.date, first), lte(workdays.date, last),
  );
  const saved = await db
    .select({
      date: workdays.date, description: workdays.description, status: workdays.status,
      schedule: workdays.schedule, halfDays: workdays.halfDays,
      correction: sql<CorrectionStatus | null>`(
        select status from corrections where corrections.workday_id = "workdays"."id"
        order by created_at desc limit 1
      )`,
      corrected: sql<boolean>`exists (
        select 1 from corrections where corrections.workday_id = "workdays"."id" and corrections.status = 'accepted'
      )`,
    })
    .from(workdays)
    .where(inMonth);
  const extras = new Map(
    saved.map(({ date, description, correction, corrected, halfDays }) => [date, { description, correction, corrected, halfDays }]),
  );
  const rows = await db
    .select({ date: workdays.date, kind: marks.kind, at: marks.markedAt })
    .from(marks)
    .innerJoin(workdays, eq(workdays.id, marks.workdayId))
    .where(and(inMonth, isValid))
    .orderBy(asc(marks.markedAt));
  const byDate = new Map<string, Mark[]>();
  for (const { date, ...row } of rows) byDate.set(date, [...(byDate.get(date) ?? []), row]);

  const free = await db
    .select().from(holidays).where(and(gte(holidays.date, first), lte(holidays.date, last)));
  const days = monthDays({
    month, today: laPazDate(now), from, to: intern.endDate ?? null,
    expected: new Set(saved.filter((day) => day.schedule).map((day) => day.date)),
    asked: new Set(saved.filter((day) => day.correction && day.correction !== "withdrawn").map((day) => day.date)),
    reviews: new Map(saved.map((day) => [day.date, day.status])),
    holidays: new Map(free.map(({ date, name }) => [date, name])), marks: byDate,
  }).map((day) => ({
    ...day, ...(extras.get(day.date) ?? { description: null, correction: null, corrected: false, halfDays: null }),
  })).map((day) => ({
    ...day, halfDays: day.review === "accepted" ? day.halfDays ?? suggestHalves(day.minutes) : null,
  }));
  return { since: created, days, minutes: days.reduce((sum, day) => sum + day.minutes, 0) };
}
