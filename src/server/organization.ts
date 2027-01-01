import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, type Db, type Tx } from "@/db";
import { areas, assignments, holidays, interns, schedules, user } from "@/db/schema";
import { sortSchedule, validateSchedule, type ScheduleBlock } from "@/lib/schedule";
import { addDays, laPazDate } from "@/lib/time";
import { logAudit } from "./audit";
import { UserError, violates } from "./errors";
import { syncWorkdays } from "./workdays";

/** Valida o lanza el primer mensaje como UserError. */
function check<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);
  return parsed.data;
}

const text = (message: string) =>
  z.string(message).trim().min(1, message).max(120, "Usa como máximo 120 caracteres.");

// ---- Áreas ----

export type Area = { id: string; name: string; floor: string };

export const listAreas = (): Promise<Area[]> => db.select().from(areas).orderBy(asc(areas.name));

const areaInput = z.object({
  name: text("Escribe el nombre del área."),
  floor: text("Escribe el piso."),
});

export async function saveArea(
  actorId: string,
  input: { id?: string; name: string; floor: string },
): Promise<string> {
  const data = check(areaInput, input);
  try {
    return await db.transaction(async (tx) => {
      if (!input.id) {
        const [created] = await tx.insert(areas).values(data).returning({ id: areas.id });
        await logAudit(tx, {
          actorId, action: "area.create", entity: "area", entityId: created.id, after: data,
        });
        return created.id;
      }
      const [before] = await tx.select().from(areas).where(eq(areas.id, input.id)).for("update");
      if (!before) throw new UserError("Esa área ya no existe.");
      await tx.update(areas).set(data).where(eq(areas.id, input.id));
      await logAudit(tx, {
        actorId, action: "area.update", entity: "area", entityId: input.id, before, after: data,
      });
      return input.id;
    });
  } catch (error) {
    if (violates(error, "unique")) throw new UserError("Ya existe un área con ese nombre.");
    throw error;
  }
}

// ---- Pasantes ----

export type InternInput = {
  userId: string;
  areaId: string;
  career: string;
  startDate: string;
  endDate?: string;
  toleranceMinutes: number;
  schedule: ScheduleBlock[];
};

const TOLERANCE = "La tolerancia va de 0 a 120 minutos.";
const internInput = z
  .object({
    areaId: text("Elige un área."),
    career: text("Escribe la carrera."),
    startDate: z.iso.date("Escribe una fecha de inicio válida."),
    endDate: z.iso.date("Escribe una fecha final válida.").optional(),
    toleranceMinutes: z.int(TOLERANCE).min(0, TOLERANCE).max(120, TOLERANCE),
  })
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    message: "La fecha final debe ser después del inicio.",
  });

export async function getIntern(userId: string, from: Db | Tx = db): Promise<InternInput | null> {
  const [row] = await from
    .select({
      userId: interns.userId, areaId: interns.areaId, career: interns.career,
      startDate: interns.startDate, endDate: interns.endDate,
      toleranceMinutes: interns.toleranceMinutes,
    })
    .from(interns)
    .where(eq(interns.userId, userId));
  if (!row) return null;
  const blocks = await from
    .select({
      weekday: schedules.weekday, startTime: schedules.startTime, endTime: schedules.endTime,
    })
    .from(schedules)
    .where(eq(schedules.internId, userId));
  return {
    ...row,
    endDate: row.endDate ?? undefined,
    // PostgreSQL devuelve HH:MM:SS.
    schedule: sortSchedule(
      blocks.map((block) => ({
        ...block, startTime: block.startTime.slice(0, 5), endTime: block.endTime.slice(0, 5),
      })),
    ),
  };
}

export async function saveIntern(
  actorId: string,
  input: InternInput,
  now = new Date(),
): Promise<void> {
  const { userId } = input;
  const data = check(internInput, input);
  const schedule = input.schedule.map(({ weekday, startTime, endTime }) => ({
    weekday, startTime, endTime,
  }));
  const problem = validateSchedule(schedule);
  if (problem) throw new UserError(problem);

  try {
    await db.transaction(async (tx) => {
      // El bloqueo pone en fila dos guardados a la vez.
      const [owner] = await tx
        .select({ role: user.role }).from(user).where(eq(user.id, userId)).for("no key update");
      if (owner?.role !== "intern") throw new UserError("Esa cuenta no es de un pasante.");
      // Los días que ya pasaron se quedan con el horario anterior.
      await syncWorkdays(tx, userId, now);
      const before = await getIntern(userId, tx);

      const row = { ...data, endDate: data.endDate ?? null };
      // Sin estos datos no podía marcar: los días anteriores no cuentan como faltas.
      const trackedFrom = laPazDate(now);
      await tx
        .insert(interns)
        .values({ userId, ...row, trackedFrom, syncedThrough: addDays(trackedFrom, -1) })
        .onConflictDoUpdate({ target: interns.userId, set: row });
      await tx.delete(schedules).where(eq(schedules.internId, userId));
      await tx.insert(schedules).values(schedule.map((block) => ({ internId: userId, ...block })));
      await logAudit(tx, {
        actorId, action: "intern.save", entity: "intern", entityId: userId,
        before, after: { ...data, schedule },
      });
    });
  } catch (error) {
    if (violates(error, "foreign-key")) throw new UserError("Elige un área.");
    throw error;
  }
}

/** Pasantes con sus datos completos, para elegirlos en las asignaciones. */
export const listInterns = () =>
  db
    .select({ id: user.id, name: user.name, areaName: areas.name, active: user.active })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .innerJoin(areas, eq(areas.id, interns.areaId))
    .orderBy(asc(user.name));

// ---- Feriados ----

export const listHolidays = () => db.select().from(holidays).orderBy(asc(holidays.date));

const holidayInput = z.object({
  date: z.iso.date("Escribe una fecha válida."),
  name: text("Escribe el nombre del feriado."),
});

export async function saveHoliday(
  actorId: string,
  input: { date: string; name: string },
): Promise<void> {
  const data = check(holidayInput, input);
  await db.transaction(async (tx) => {
    const [before] = await tx
      .select().from(holidays).where(eq(holidays.date, data.date)).for("update");
    await tx
      .insert(holidays).values(data)
      .onConflictDoUpdate({ target: holidays.date, set: { name: data.name } });
    await logAudit(tx, {
      actorId, action: "holiday.save", entity: "holiday", entityId: data.date, before, after: data,
    });
  });
}

export async function removeHoliday(actorId: string, date: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [before] = await tx.delete(holidays).where(eq(holidays.date, date)).returning();
    if (!before) return;
    await logAudit(tx, {
      actorId, action: "holiday.remove", entity: "holiday", entityId: date, before,
    });
  });
}

// ---- Asignaciones ----

export type Targets = { internIds: string[]; areaIds: string[] };

const collect = (rows: { internId: string | null; areaId: string | null }[]): Targets => ({
  internIds: rows.flatMap((row) => row.internId ?? []),
  areaIds: rows.flatMap((row) => row.areaId ?? []),
});

export async function getAssignments(assigneeId: string): Promise<Targets> {
  return collect(await db.select().from(assignments).where(eq(assignments.assigneeId, assigneeId)));
}

export async function setAssignments(
  actorId: string,
  assigneeId: string,
  targets: Targets,
): Promise<void> {
  const after: Targets = {
    internIds: [...new Set(targets.internIds)], areaIds: [...new Set(targets.areaIds)],
  };
  try {
    await db.transaction(async (tx) => {
      const [assignee] = await tx
        .select({ role: user.role }).from(user).where(eq(user.id, assigneeId)).for("no key update");
      if (assignee?.role !== "supervisor" && assignee?.role !== "viewer")
        throw new UserError("Solo se asignan pasantes a supervisores y observadores.");

      const removed = await tx
        .delete(assignments).where(eq(assignments.assigneeId, assigneeId)).returning();
      const rows = [
        ...after.internIds.map((internId) => ({ assigneeId, internId })),
        ...after.areaIds.map((areaId) => ({ assigneeId, areaId })),
      ];
      if (rows.length) await tx.insert(assignments).values(rows);
      await logAudit(tx, {
        actorId, action: "assignment.set", entity: "user", entityId: assigneeId,
        before: collect(removed), after,
      });
    });
  } catch (error) {
    if (violates(error, "foreign-key"))
      throw new UserError("Un pasante o área ya no existe. Recarga la página.");
    throw error;
  }
}
