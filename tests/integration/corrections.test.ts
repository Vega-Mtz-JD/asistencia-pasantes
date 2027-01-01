import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { db } from "@/db";
import { auditLogs, corrections, marks, workdays } from "@/db/schema";
import { getMonth, getToday, mark } from "@/server/attendance";
import { decideCorrection, requestCorrection, respond, withdrawCorrection } from "@/server/corrections";
import { saveArea, saveHoliday, saveIntern, setAssignments } from "@/server/organization";
import { acceptAll, decide, getOwnDay, getReview, listReviewable } from "@/server/review";
import { verify } from "@/server/verifications";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

const on = (day: number, time = "10:00:00") => new Date(`2027-01-${String(day).padStart(2, "0")}T${time}-04:00`);
const monday = on(11);

/** Ana: 4 completo y verificado, 5 sin salida, 6 al 8 sin registro. Hoy es lunes 11. */
async function setup() {
  const admin = (await makeUser("admin")).id;
  const ana = (await makeUser("intern", { name: "Ana", createdAt: on(4, "07:00:00") })).id;
  const eva = (await makeUser("supervisor", { name: "Eva" })).id;
  const luis = (await makeUser("staff", { name: "Luis" })).id;
  const areaId = await saveArea(admin, { name: "Sistemas", floor: "2" });
  await saveIntern(admin, {
    userId: ana, areaId, career: "Sistemas", startDate: "2027-01-04", toleranceMinutes: 15,
    schedule: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startTime: "08:00", endTime: "12:00" })),
  }, on(4));
  const send = (kind: "in" | "out", now: Date) =>
    mark(ana, { kind, requestId: crypto.randomUUID(), position: null, ip: null, deviceId: "x" }, now);
  await send("in", on(4, "08:00:20"));
  await verify(luis, ana, on(4, "08:05:00"));
  await send("out", on(4, "12:00:40"));
  await send("in", on(5, "08:00:00"));
  await setAssignments(admin, eva, { internIds: [ana], areaIds: [] });
  const day = async (number: number) =>
    (await getReview(eva, ana, undefined, monday))!.days.find((d) => Number(d.date.slice(8)) === number)!;
  /** Como la pantalla: envía la versión del día que mostraba. */
  const ask = async (number: number, proposed: { start: string; end: string | null }[], reason = "Olvidé marcar") => {
    const date = `2027-01-${String(number).padStart(2, "0")}`;
    const version = (await getOwnDay(ana, date, monday))?.day?.version ?? null;
    return requestCorrection(ana, date, { proposed, reason, version }, monday);
  };
  const observe = async (number: number) =>
    decide(eva, ana, [await day(number)], { decision: "observe", reason: "late" }, monday);
  return { admin, ana, eva, areaId, send, day, ask, observe };
}
const full = [{ start: "08:00", end: "12:00" }];

describe("responder", () => {
  test("es correcto o una explicación, una sola vez", async () => {
    const { ana, eva, day, observe } = await setup();
    await observe(4);
    await observe(5);
    await respond(ana, await day(4), null, monday);
    expect(await day(4)).toMatchObject({ status: "answered", version: 3, lastReview: { response: null, respondedAt: monday } });
    const five = await day(5);
    await expect(respond(ana, five, " ", monday)).rejects.toThrow("Escribe tu respuesta.");
    await expect(respond(ana, five, "x".repeat(501), monday)).rejects.toThrow("Usa como máximo 500 caracteres.");
    await respond(ana, five, " Hubo paro ", monday);
    expect((await day(5)).lastReview?.response).toBe("Hubo paro");
    await expect(respond(ana, await day(5), "Otra", monday)).rejects.toThrow("Este día ya no espera una respuesta.");
    expect((await listReviewable(eva, monday))[0]).toMatchObject({ pending: 5, answered: 2 });
  });

  test("no responde días ajenos ni una versión vieja", async () => {
    const { ana, day, observe } = await setup();
    await observe(4);
    const four = await day(4);
    await expect(respond("otro", four, null, monday)).rejects.toThrow("Este día ya no espera una respuesta.");
    await expect(respond(ana, { ...four, version: 1 }, null, monday)).rejects.toThrow("Este día cambió. Recarga la página.");
  });
});

describe("pedir una corrección", () => {
  test("responde un día observado, y uno pendiente sigue pendiente", async () => {
    const { ask, day, observe } = await setup();
    await observe(5);
    await ask(5, full);
    expect(await day(5)).toMatchObject({
      status: "answered", version: 3, lastReview: { response: "Olvidé marcar" },
      correction: { proposed: full, reason: "Olvidé marcar", status: "pending" },
    });
    await ask(6, full);
    expect(await day(6)).toMatchObject({ status: "pending", version: 2, corrected: false });
  });

  test("mientras espera no se cierra ese día", async () => {
    const { ana, eva, ask, day } = await setup();
    await ask(4, [{ start: "08:00", end: "13:00" }]);
    expect(await acceptAll(eva, ana, [await day(4)], monday)).toEqual({ accepted: 0, changed: 0 });
    await expect(decide(eva, ana, [await day(4)], { decision: "accept" }, monday))
      .rejects.toThrow("Resuelve primero la corrección de ese día.");
  });

  test("sirve para un domingo sin fila", async () => {
    const { eva, ask, day } = await setup();
    await ask(10, full);
    const sunday = await day(10);
    expect(sunday).toMatchObject({ status: "pending", segments: [], schedule: [] });
    await decideCorrection(eva, sunday.correction!.id, { accept: false, comment: "No hubo trabajo" }, monday);
    expect(await day(10)).toBeUndefined();
  });

  test("no responde sin querer una pregunta que el pasante no vio", async () => {
    const { ana, day, observe } = await setup();
    const seen = await day(5);
    await observe(5);
    await expect(requestCorrection(ana, "2027-01-05", { proposed: full, reason: "x", version: seen.version }, monday))
      .rejects.toThrow("Este día cambió mientras escribías. Revísalo y envía de nuevo.");
    expect((await day(5)).status).toBe("observed");
  });

  test("rechaza lo que no corresponde", async () => {
    const { ana, eva, ask, day } = await setup();
    await expect(ask(11, full)).rejects.toThrow("Podrás corregir este día desde mañana.");
    await expect(ask(12, full)).rejects.toThrow("Ese día todavía no llega.");
    await expect(ask(3, full)).rejects.toThrow("Ese día es anterior a tu pasantía.");
    await expect(requestCorrection(ana, "2027-02-30", { proposed: full, reason: "x", version: null }, monday)).rejects.toThrow("Recarga la página e intenta de nuevo.");
    await expect(ask(6, full, " ")).rejects.toThrow("Escribe el motivo.");
    await expect(ask(6, [])).rejects.toThrow("No cambiaste ninguna hora.");
    await expect(ask(6, "x" as never)).rejects.toThrow("Recarga la página e intenta de nuevo.");
    const both = await Promise.allSettled([ask(6, full), ask(6, full)]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    await expect(ask(6, full)).rejects.toThrow("Ya pediste una corrección para este día.");
    await decide(eva, ana, [await day(4)], { decision: "accept" }, monday);
    await expect(ask(4, [])).rejects.toThrow("Este día ya está cerrado. Si hay un error, habla con tu supervisor.");
  });
});

describe("resolver una corrección", () => {
  test("aceptar conserva la marca que no cambia, anula las demás y agrega las nuevas", async () => {
    const { ana, eva, ask, day } = await setup();
    const before = await db.select().from(marks).orderBy(asc(marks.markedAt));
    await ask(4, [{ start: "08:00", end: "11:00" }, { start: "14:00", end: "16:00" }]);
    await decideCorrection(eva, (await day(4)).correction!.id, { accept: true }, monday);
    const four = await day(4);
    expect(four.segments.map(({ start, end }) => [start, end])).toEqual([["08:00", "11:00"], ["14:00", "16:00"]]);
    expect(four).toMatchObject({ corrected: true, version: 3, complete: true, minutes: 300 });
    expect(four.marks[0]).toMatchObject({ at: on(4, "08:00:20"), verifiedBy: ["Luis"] });
    const after = await db.select().from(marks).orderBy(asc(marks.markedAt));
    expect(after).toHaveLength(before.length + 3);
    expect(after.filter((m) => m.voidedBy).map((m) => m.id)).toEqual([before[1].id]);
    for (const added of after.filter((m) => m.correctionId))
      expect(added).toMatchObject({ location: null, distanceMeters: null, officeNetwork: null, deviceId: null, voidedBy: null });
    expect((await getMonth(ana, "2027-01", monday))?.days.find((d) => d.date === "2027-01-04")?.minutes).toBe(300);
    expect(await acceptAll(eva, ana, [four], monday)).toEqual({ accepted: 1, changed: 0 });
  });

  test("quitar todas deja el día sin registro", async () => {
    const { ana, eva, ask, day } = await setup();
    await ask(5, []);
    await decideCorrection(eva, (await day(5)).correction!.id, { accept: true }, monday);
    expect(await day(5)).toMatchObject({ segments: [], marks: [], corrected: true });
    expect((await getToday(ana, on(5, "18:00:00")))?.marks).toEqual([]);
    expect((await getMonth(ana, "2027-01", monday))?.days.find((d) => d.date === "2027-01-05")?.status).toBe("no-record");
  });

  test("rechazar no toca las marcas y deja volver a pedir", async () => {
    const { eva, ask, day } = await setup();
    const before = await db.select().from(marks);
    await ask(5, full);
    const { id } = (await day(5)).correction!;
    await decideCorrection(eva, id, { accept: false, comment: "Ese día no te vi" }, monday);
    expect(await db.select().from(marks)).toEqual(before);
    expect(await day(5)).toMatchObject({ corrected: false, correction: { status: "rejected", comment: "Ese día no te vi" } });
    await ask(5, full, "Pregunta a Luis");
    const logs = (await db.select().from(auditLogs)).map((log) => log.action).filter((a) => a.startsWith("correction"));
    expect(logs.sort()).toEqual(["correction.reject", "correction.request", "correction.request"]);
  });

  test("solo un supervisor asignado, y una sola vez", async () => {
    const { admin, ana, eva, areaId, ask, day } = await setup();
    const raul = (await makeUser("supervisor")).id;
    await ask(5, full);
    const { id } = (await day(5)).correction!;
    for (const other of [raul, ana, admin])
      await expect(decideCorrection(other, id, { accept: true }, monday)).rejects.toThrow("Este pasante ya no está asignado a ti.");
    await expect(decideCorrection(eva, "nada", { accept: true }, monday)).rejects.toThrow("Esta corrección ya se resolvió.");
    await setAssignments(admin, raul, { internIds: [], areaIds: [areaId] });
    const both = await Promise.allSettled([
      decideCorrection(eva, id, { accept: true }, monday), decideCorrection(raul, id, { accept: false }, monday),
    ]);
    const failed = both.filter((r) => r.status === "rejected");
    expect(failed).toHaveLength(1);
    expect(failed[0].reason.message).toBe("Esta corrección ya se resolvió.");
    const [saved] = await db.select().from(corrections).where(eq(corrections.id, id));
    expect(saved).toMatchObject({ decidedAt: monday, status: both[0].status === "fulfilled" ? "accepted" : "rejected" });
    expect(await db.$count(workdays, eq(workdays.date, "2027-01-05"))).toBe(1);
  });
});

describe("lo que ve el pasante", () => {
  test("hoy muestra su horario, no que esté fuera de él", async () => {
    const { ana } = await setup();
    const own = await getOwnDay(ana, "2027-01-05", on(5, "09:00:00"));
    expect(own).toMatchObject({ isToday: true, day: { schedule: [{ startTime: "08:00", endTime: "12:00" }] } });
  });

  test("un domingo rechazado sigue a la vista con su explicación", async () => {
    const { ana, eva, ask, day } = await setup();
    await ask(10, full);
    await decideCorrection(eva, (await day(10)).correction!.id, { accept: false, comment: "Ese día no te vi" }, monday);
    expect((await getOwnDay(ana, "2027-01-10", monday))?.day).toMatchObject({
      visible: false, correction: { status: "rejected", comment: "Ese día no te vi" },
    });
    expect((await getMonth(ana, "2027-01", monday))?.days.find((d) => d.date === "2027-01-10"))
      .toMatchObject({ status: "no-record", correction: "rejected" });
  });

  test("una corrección fuera de las fechas de la pasantía también aparece en su historial", async () => {
    const { admin, ana, areaId, ask } = await setup();
    await saveIntern(admin, {
      userId: ana, areaId, career: "Sistemas", startDate: "2027-01-04", endDate: "2027-01-06", toleranceMinutes: 15,
      schedule: [{ weekday: 1, startTime: "08:00", endTime: "12:00" }],
    }, monday);
    await ask(8, full);
    expect((await getMonth(ana, "2027-01", monday))?.days.find((d) => d.date === "2027-01-08"))
      .toMatchObject({ correction: "pending" });
  });

  test("un feriado agregado tarde se dice en un día ya observado", async () => {
    const { admin, day, observe } = await setup();
    await observe(6);
    await saveHoliday(admin, { date: "2027-01-06", name: "Reyes" });
    expect(await day(6)).toMatchObject({ status: "observed", holiday: "Reyes" });
    expect((await day(5)).holiday).toBeNull();
  });
});

describe("retirar una corrección", () => {
  const GONE = "Esta corrección ya se resolvió.";

  test("queda guardada como retirada y deja pedir otra", async () => {
    const { ana, eva, ask, day } = await setup();
    await ask(5, full);
    const { correction, version } = await day(5);
    await withdrawCorrection(ana, correction!.id, monday);
    expect(await day(5)).toMatchObject({
      status: "pending", version: version + 1, corrected: false, correction: { status: "withdrawn" },
    });
    await expect(withdrawCorrection(ana, correction!.id, monday)).rejects.toThrow(GONE);
    await expect(decideCorrection(eva, correction!.id, { accept: true }, monday)).rejects.toThrow(GONE);
    await ask(5, [{ start: "08:00", end: "11:00" }]);
    expect(await db.$count(corrections)).toBe(2);
    const logs = (await db.select().from(auditLogs)).filter((log) => log.action === "correction.withdraw");
    expect(logs).toMatchObject([{ actorId: ana, entityId: correction!.id }]);
  });

  test("no retira la de otra persona ni una ya resuelta", async () => {
    const { ana, eva, ask, day } = await setup();
    await ask(5, full);
    const { id } = (await day(5)).correction!;
    await expect(withdrawCorrection("otro", id, monday)).rejects.toThrow(GONE);
    await decideCorrection(eva, id, { accept: true }, monday);
    await expect(withdrawCorrection(ana, id, monday)).rejects.toThrow(GONE);
    expect((await day(5)).correction).toMatchObject({ status: "accepted" });
  });

  test("retirar y aceptar a la vez deja un solo resultado", async () => {
    const { ana, eva, ask, day } = await setup();
    await ask(5, full);
    const { id } = (await day(5)).correction!;
    const both = await Promise.allSettled([
      withdrawCorrection(ana, id, monday), decideCorrection(eva, id, { accept: true }, monday),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const five = await day(5);
    expect(five.corrected).toBe(both[1].status === "fulfilled");
    expect(five.complete).toBe(five.corrected);
  });

  test("un domingo pedido por error deja de mostrarse", async () => {
    const { ana, ask, day } = await setup();
    await ask(10, full);
    await withdrawCorrection(ana, (await day(10)).correction!.id, monday);
    expect(await day(10)).toBeUndefined();
    expect((await getMonth(ana, "2027-01", monday))?.days.map((d) => d.date)).not.toContain("2027-01-10");
  });
});
