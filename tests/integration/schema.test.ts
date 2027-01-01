import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { db } from "@/db";
import { areas, assignments, auditLogs, interns, schedules } from "@/db/schema";
import { logAudit } from "@/server/audit";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

/** La base rechaza la operación por la restricción indicada. */
const rejects = (query: PromiseLike<unknown>, message: string) =>
  expect(Promise.resolve(query)).rejects.toMatchObject({
    cause: { message: expect.stringContaining(message) },
  });

async function makeIntern() {
  const person = await makeUser("intern");
  const [area] = await db.insert(areas).values({ name: "Sistemas", floor: "2" }).returning();
  await db.insert(interns).values({
    userId: person.id, areaId: area.id, career: "Sistemas", startDate: "2027-01-04",
  });
  return { internId: person.id, areaId: area.id };
}

describe("asignaciones", () => {
  test("rechaza una asignación sin pasante ni área", async () => {
    const boss = await makeUser("supervisor");
    await rejects(db.insert(assignments).values({ assigneeId: boss.id }), "assignment_one_target");
  });

  test("rechaza una asignación con pasante y área a la vez", async () => {
    const boss = await makeUser("supervisor");
    const targets = await makeIntern();
    await rejects(
      db.insert(assignments).values({ assigneeId: boss.id, ...targets }),
      "assignment_one_target",
    );
  });
});

describe("horarios", () => {
  test.each(["08:00", "07:00"])("rechaza salir a las %s si se entra a las 08:00", async (endTime) => {
    const { internId } = await makeIntern();
    await rejects(
      db.insert(schedules).values({ internId, weekday: 1, startTime: "08:00", endTime }),
      "schedule_order",
    );
  });

  test.each([0, 8])("rechaza el día %i", async (weekday) => {
    const { internId } = await makeIntern();
    await rejects(
      db.insert(schedules).values({ internId, weekday, startTime: "08:00", endTime: "12:00" }),
      "schedule_weekday",
    );
  });
});

describe("historial", () => {
  const entry = { actorId: null, action: "prueba", entity: "user", entityId: "1" };

  test("guarda los registros nuevos", async () => {
    await logAudit(db, { ...entry, after: { name: "Ana" } });
    expect(await db.select().from(auditLogs)).toMatchObject([{ ...entry, after: { name: "Ana" } }]);
  });

  test("no deja cambiar ni borrar registros", async () => {
    await logAudit(db, entry);
    await rejects(
      db.update(auditLogs).set({ action: "otra" }).where(eq(auditLogs.entityId, "1")),
      "solo se agrega",
    );
    await rejects(db.delete(auditLogs), "solo se agrega");
  });
});
