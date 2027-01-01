import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { db } from "@/db";
import { auditLogs, reviews, workdays } from "@/db/schema";
import { mark } from "@/server/attendance";
import { removeHoliday, saveArea, saveHoliday, saveIntern, setAssignments } from "@/server/organization";
import { acceptAll, decide, getReview, listReviewable, type ReviewDay } from "@/server/review";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

const on = (day: number, time = "10:00") =>
  new Date(`2027-01-${String(day).padStart(2, "0")}T${time}:00-04:00`);
/** Lunes 11: la semana del 4 al 10 ya pasó. */
const monday = on(11);
const CHANGED = "Un día cambió mientras lo revisabas. Mira la lista de nuevo.";
const DENIED = "Este pasante ya no está asignado a ti.";

async function punch(internId: string, day: number, ...times: string[]) {
  for (const [i, time] of times.entries())
    await mark(internId, {
      kind: i % 2 ? "out" : "in", requestId: crypto.randomUUID(), position: null, ip: null, deviceId: "x",
    }, on(day, time));
}

/** Ana: 4 y 5 completos, 6 sin registro, 7 sin salida, 8 sin registro, sábado 9 completo, hoy marcó. */
async function setup() {
  const admin = (await makeUser("admin")).id;
  const ana = (await makeUser("intern", { name: "Ana", createdAt: on(4, "07:00") })).id;
  const eva = (await makeUser("supervisor", { name: "Eva" })).id;
  const areaId = await saveArea(admin, { name: "Sistemas", floor: "2" });
  await saveIntern(admin, {
    userId: ana, areaId, career: "Sistemas", startDate: "2027-01-04", toleranceMinutes: 15,
    schedule: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startTime: "08:00", endTime: "12:00" })),
  }, on(4));
  await punch(ana, 4, "08:00", "12:00");
  await punch(ana, 5, "08:20", "12:00");
  await punch(ana, 7, "08:00");
  await punch(ana, 9, "09:00", "11:00");
  await punch(ana, 11, "08:00", "09:00");
  await setAssignments(admin, eva, { internIds: [ana], areaIds: [] });
  const days = async (by = eva) => (await getReview(by, ana, undefined, monday))!.days;
  const pick = async (...dates: number[]) => (await days()).filter((day) => dates.includes(Number(day.date.slice(8))));
  const statuses = async () =>
    (await db.select().from(workdays).where(eq(workdays.internId, ana)).orderBy(asc(workdays.date)))
      .map((day) => `${Number(day.date.slice(8))} ${day.status}`);
  return { admin, ana, eva, areaId, days, pick, statuses };
}

const numbers = (days: ReviewDay[]) => days.map((day) => Number(day.date.slice(8)));

describe("permisos", () => {
  test("revisa el asignado directo o por área; nadie más", async () => {
    const { admin, ana, eva, areaId, days } = await setup();
    const seen = await days();
    const raul = (await makeUser("supervisor")).id;
    const viewer = (await makeUser("viewer")).id;
    await setAssignments(admin, viewer, { internIds: [ana], areaIds: [areaId] });
    for (const other of [raul, viewer, admin, ana]) {
      expect(await getReview(other, ana, undefined, monday)).toBeNull();
      expect(await listReviewable(other, monday)).toEqual([]);
      await expect(acceptAll(other, ana, seen, monday)).rejects.toThrow(DENIED);
      await expect(decide(other, ana, seen.slice(0, 1), { decision: "accept" }, monday)).rejects.toThrow(DENIED);
    }
    await setAssignments(admin, raul, { internIds: [], areaIds: [areaId] });
    expect(numbers(await days(raul))).toEqual([4, 5, 6, 7, 8, 9]);
    await setAssignments(admin, eva, { internIds: [], areaIds: [] });
    await expect(acceptAll(eva, ana, seen, monday)).rejects.toThrow(DENIED);
  });

  test("asignado de las dos formas aparece una sola vez", async () => {
    const { admin, ana, eva, areaId } = await setup();
    await setAssignments(admin, eva, { internIds: [ana], areaIds: [areaId] });
    expect(await listReviewable(eva, monday)).toEqual([
      { internId: ana, name: "Ana", areaName: "Sistemas", pending: 6, answered: 0, reviewedThrough: null },
    ]);
  });
});

test("trae los días sin cerrar hasta ayer, con lo necesario para decidir", async () => {
  const { admin, days } = await setup();
  const all = await days();
  expect(numbers(all)).toEqual([4, 5, 6, 7, 8, 9]);
  expect(all.map((day) => day.complete)).toEqual([true, true, false, false, false, true]);
  expect(all[1]).toMatchObject({
    status: "pending", minutes: 220, segments: [{ start: "08:20", end: "12:00" }],
    schedule: [{ startTime: "08:00", endTime: "12:00" }], lastReview: null,
  });
  expect(all[5].schedule).toEqual([]);
  await saveHoliday(admin, { date: "2027-01-06", name: "Reyes" });
  expect(numbers(await days())).toEqual([4, 5, 7, 8, 9]);
});

describe("aceptar todo", () => {
  test("cierra los completos y deja los que tienen dudas", async () => {
    const { ana, eva, days, pick, statuses } = await setup();
    await decide(eva, ana, await pick(5), { decision: "observe", reason: "late" }, monday);
    expect(await acceptAll(eva, ana, await days(), monday)).toEqual({ accepted: 1, changed: 0 });
    expect(await statuses()).toEqual([
      "4 accepted", "5 observed", "6 pending", "7 pending", "8 pending", "9 pending", "11 pending",
    ]);
    expect((await getReview(eva, ana, undefined, monday))?.reviewedThrough).toBe("2027-01-04");
  });

  test("no cierra lo que cambió ni lo que no se vio", async () => {
    const { ana, eva, days, statuses } = await setup();
    const seen = (await days()).filter((day) => day.date !== "2027-01-09");
    await db.update(workdays).set({ version: 2 }).where(eq(workdays.date, "2027-01-05"));
    expect(await acceptAll(eva, ana, seen, monday)).toEqual({ accepted: 1, changed: 1 });
    expect((await statuses()).filter((day) => day.includes("accepted"))).toEqual(["4 accepted"]);
  });

  test("dos supervisores a la vez cierran una sola vez", async () => {
    const { admin, ana, eva, areaId, days, pick } = await setup();
    const raul = (await makeUser("supervisor")).id;
    await setAssignments(admin, raul, { internIds: [], areaIds: [areaId] });
    const seen = await days();
    const results = await Promise.all([acceptAll(eva, ana, seen, monday), acceptAll(raul, ana, seen, monday)]);
    expect(results.map((r) => r.accepted).sort()).toEqual([0, 2]);
    expect(results.map((r) => r.changed).sort()).toEqual([0, 2]);
    expect(await db.select().from(reviews)).toHaveLength(2);
    const six = await pick(6);
    const both = await Promise.allSettled([
      decide(eva, ana, six, { decision: "absent" }, monday), decide(raul, ana, six, { decision: "justify" }, monday),
    ]);
    const failed = both.filter((r) => r.status === "rejected");
    expect(failed).toHaveLength(1);
    expect(failed[0].reason.message).toBe(CHANGED);
  });

  test("hoy no se acepta aunque lo envíen", async () => {
    const { ana, eva } = await setup();
    const [today] = await db.select().from(workdays).where(eq(workdays.date, "2027-01-11"));
    expect(await acceptAll(eva, ana, [today], monday)).toEqual({ accepted: 0, changed: 1 });
    await expect(decide(eva, ana, [today], { decision: "accept" }, monday)).rejects.toThrow(CHANGED);
  });
});

describe("cuánto suma cada día", () => {
  const halves = async (ana: string) =>
    (await db.select().from(workdays).where(eq(workdays.internId, ana)).orderBy(asc(workdays.date)))
      .filter((day) => day.status === "accepted").map((day) => [Number(day.date.slice(8)), day.halfDays]);

  test("sugiere, y deja aparte los días distintos a su horario", async () => {
    const { admin, ana, eva, days } = await setup();
    await punch(ana, 5, "14:00", "17:00");
    await saveHoliday(admin, { date: "2027-01-04", name: "Feriado" });
    expect((await days()).map(({ usual, suggested, halfDays }) => [usual, suggested, halfDays])).toEqual([
      [false, 1, null], [false, 2, null], [false, null, null], [false, 1, null], [false, null, null], [false, 1, null],
    ]);
    expect(await acceptAll(eva, ana, await days(), monday)).toEqual({ accepted: 0, changed: 0 });
    await removeHoliday(admin, "2027-01-04");
    expect(await acceptAll(eva, ana, await days(), monday)).toEqual({ accepted: 1, changed: 0 });
    expect(await halves(ana)).toEqual([[4, 1]]);
  });

  test("el supervisor confirma o cambia, queda en la auditoría y reabrir lo borra", async () => {
    const { ana, eva, pick } = await setup();
    const [four, nine] = await pick(4, 9);
    await decide(eva, ana, [{ ...four, halfDays: 3 }, { id: nine.id, version: nine.version }], { decision: "accept" }, monday);
    expect(await halves(ana)).toEqual([[4, 3], [9, 1]]);
    const logs = (await db.select().from(auditLogs)).filter((log) => log.action === "workday.accept");
    expect(logs.find((log) => log.entityId === four.id)?.after).toMatchObject({ halfDays: 3, suggested: 1 });
    const closed = (await getReview(eva, ana, "2027-01", monday))!.days.filter((day) => day.id === four.id);
    expect(closed[0]).toMatchObject({ halfDays: 3, suggested: 1 });
    await decide(eva, ana, closed, { decision: "reopen", comment: "x" }, monday);
    expect((await pick(4))[0].halfDays).toBeNull();
    expect(await halves(ana)).toEqual([[9, 1]]);
  });

  test("un día aceptado antes de este cambio usa la sugerencia", async () => {
    const { ana, eva, pick } = await setup();
    const [four] = await pick(4);
    await db.update(workdays).set({ status: "accepted" }).where(eq(workdays.id, four.id));
    const month = (await getReview(eva, ana, "2027-01", monday))!.days;
    expect(month.find((day) => day.id === four.id)).toMatchObject({ halfDays: 1 });
  });

  test("solo admite medio día, día completo o día y medio", async () => {
    const { ana, eva, pick, statuses } = await setup();
    const [four] = await pick(4);
    for (const halfDays of [0, 4, 1.5, "2"] as never[])
      await expect(decide(eva, ana, [{ ...four, halfDays }], { decision: "accept" }, monday))
        .rejects.toThrow("Recarga la página e intenta de nuevo.");
    expect((await statuses())[0]).toBe("4 pending");
  });
});

describe("decidir", () => {
  test("observar varios días guarda motivo, comentario y auditoría", async () => {
    const { ana, eva, pick } = await setup();
    await decide(eva, ana, await pick(4, 5), { decision: "observe", reason: "other", comment: " ¿Todo bien?\r\nCuéntame " }, monday);
    const [four] = await pick(4);
    expect(four).toMatchObject({
      status: "observed", version: 2,
      lastReview: { decision: "observe", reason: "other", comment: "¿Todo bien?\nCuéntame", response: null, by: "Eva" },
    });
    expect(await db.select().from(reviews)).toHaveLength(2);
    const logs = (await db.select().from(auditLogs)).filter((log) => log.entity === "workday");
    expect(logs).toHaveLength(2);
    expect(logs[0]).toMatchObject({ actorId: eva, action: "workday.observe", before: { status: "pending" }, after: { status: "observed" } });
  });

  test("observar exige motivo, y otro o reabrir exigen comentario", async () => {
    const { ana, eva, pick } = await setup();
    const four = await pick(4);
    const attempt = (input: Parameters<typeof decide>[3]) => decide(eva, ana, four, input, monday);
    await expect(attempt({ decision: "observe" })).rejects.toThrow("Elige un motivo.");
    await expect(attempt({ decision: "observe", reason: "x" as never })).rejects.toThrow("Elige un motivo.");
    await expect(attempt({ decision: "observe", reason: "other", comment: " " })).rejects.toThrow("Escribe un comentario.");
    await expect(attempt({ decision: "observe", reason: "late", comment: "x".repeat(501) })).rejects.toThrow("Usa como máximo 500 caracteres.");
    await expect(attempt({ decision: "borrar" as never })).rejects.toThrow("Recarga la página e intenta de nuevo.");
    await attempt({ decision: "accept" });
    const [closed] = (await getReview(eva, ana, "2027-01", monday))!.days;
    await expect(decide(eva, ana, [closed], { decision: "reopen" }, monday)).rejects.toThrow("Escribe un comentario.");
    await decide(eva, ana, [closed], { decision: "reopen", comment: "Me equivoqué" }, monday);
    expect((await pick(4))[0]).toMatchObject({ status: "pending", version: 3 });
  });

  test("si uno no se puede, no cambia ninguno", async () => {
    const { admin, ana, eva, areaId, pick, statuses } = await setup();
    await pick(4); // Guarda los días esperados.
    const before = await statuses();
    await expect(decide(eva, ana, await pick(4, 6), { decision: "accept" }, monday))
      .rejects.toThrow("Esa opción no corresponde a todos los días elegidos.");
    const beto = (await makeUser("intern", { createdAt: on(4) })).id;
    await saveIntern(admin, {
      userId: beto, areaId, career: "x", startDate: "2027-01-04", toleranceMinutes: 15,
      schedule: [{ weekday: 1, startTime: "08:00", endTime: "12:00" }],
    }, on(4));
    await punch(beto, 5, "08:00", "12:00");
    const [foreign] = await db.select().from(workdays).where(eq(workdays.internId, beto));
    await expect(decide(eva, ana, [...(await pick(4)), foreign], { decision: "accept" }, monday)).rejects.toThrow(CHANGED);
    await expect(decide(eva, ana, [], { decision: "accept" }, monday)).rejects.toThrow("Elige al menos un día.");
    expect(await statuses()).toEqual(before);
    expect(await db.select().from(reviews)).toHaveLength(0);
  });

  test("todo cerrado: dice hasta cuándo, y el mes muestra lo cerrado", async () => {
    const { ana, eva, pick } = await setup();
    await decide(eva, ana, await pick(4, 5, 7, 9), { decision: "accept" }, monday);
    await decide(eva, ana, await pick(6), { decision: "absent" }, monday);
    await decide(eva, ana, await pick(8), { decision: "justify", comment: "Examen" }, monday);
    expect(await getReview(eva, ana, undefined, monday)).toMatchObject({ days: [], reviewedThrough: "2027-01-09" });
    expect((await listReviewable(eva, monday))[0]).toMatchObject({ pending: 0, reviewedThrough: "2027-01-09" });
    const month = (await getReview(eva, ana, "2027-01", monday))!.days;
    expect(month.map((day) => day.status)).toEqual(["accepted", "accepted", "absent", "accepted", "justified", "accepted"]);
    expect((await getReview(eva, ana, "2026-12", monday))?.days).toEqual([]);
  });
});
