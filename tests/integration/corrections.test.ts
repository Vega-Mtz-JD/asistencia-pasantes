import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { db } from "@/db";
import { auditLogs, corrections, interns, marks, reviews } from "@/db/schema";
import { getToday, mark, setDescription } from "@/server/attendance";
import { requestCorrection, respond, withdrawCorrection } from "@/server/corrections";
import { getCalendar } from "@/server/calendar";
import { getReport } from "@/server/reports";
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
  const ask = async (number: number, proposed: { start: string; end: string | null }[], reason = "Olvidé marcar", description = "Soporte") => {
    const date = `2027-01-${String(number).padStart(2, "0")}`;
    const version = (await getOwnDay(ana, date, monday))?.day?.version ?? null;
    return requestCorrection(ana, date, { proposed, reason, description, version }, monday);
  };
  const observe = async (number: number) =>
    decide(eva, ana, [await day(number)], { decision: "observe", reason: "late" }, monday);
  const accept = async (number: number, halfDays?: 1 | 2 | 3) =>
    decide(eva, ana, [{ ...(await day(number)), halfDays }], { decision: "accept" }, monday);
  const sendBack = async (number: number, comment = "Ese día no te vi") =>
    decide(eva, ana, [await day(number)], { decision: "observe", reason: "other", comment }, monday);
  return { admin, ana, eva, areaId, send, day, ask, observe, accept, sendBack };
}
/** Un día ya cerrado, que no sale en la lista por revisar. */
const closed = async (ana: string, number: number) =>
  (await getOwnDay(ana, `2027-01-${String(number).padStart(2, "0")}`, monday))!.day!;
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

  test("«es correcto» no sirve para un día llenado que le devolvieron; sí para uno vacío sin enviar", async () => {
    const { ana, day, ask, observe, sendBack } = await setup();
    await ask(6, full);
    await sendBack(6);
    await expect(respond(ana, await day(6), null, monday)).rejects.toThrow("Corrige el día o explica qué pasó.");
    await respond(ana, await day(6), "Me equivoqué de día", monday);
    await observe(7);
    await respond(ana, await day(7), null, monday);
    expect(await day(7)).toMatchObject({ status: "answered" });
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

  test("mientras espera no entra en Aceptar todo ni se cierra como ausencia", async () => {
    const { ana, eva, ask, day } = await setup();
    await ask(4, [{ start: "08:00", end: "13:00" }]);
    expect(await acceptAll(eva, ana, [await day(4)], monday)).toEqual({ accepted: 0, changed: 0 });
    for (const decision of ["absent", "justify"] as const)
      await expect(decide(eva, ana, [await day(4)], { decision }, monday))
        .rejects.toThrow("Esa opción no corresponde a todos los días elegidos.");
  });

  test("llenar un día vacío pide qué hizo, y el motivo es opcional", async () => {
    const { ask, day } = await setup();
    await expect(ask(6, full, "", " ")).rejects.toThrow("Escribe qué hiciste.");
    await expect(ask(6, full, "", "x".repeat(501))).rejects.toThrow("Usa como máximo 500 caracteres.");
    await ask(6, full, "", " Inventario ");
    expect(await day(6)).toMatchObject({
      status: "pending", minutes: 0, filledLater: true, suggested: 1, description: null,
      correction: { reason: "Llenado después", description: "Inventario" },
    });
    await ask(5, full);
    expect((await day(5)).filledLater).toBe(false);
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
    await expect(ask(5, full, " ")).rejects.toThrow("Escribe el motivo.");
    await expect(ask(6, [])).rejects.toThrow("Escribe las horas de ese día.");
    await expect(ask(5, [{ start: "08:00", end: null }], "x", "")).rejects.toThrow("No cambiaste nada.");
    await expect(ask(6, "x" as never)).rejects.toThrow("Recarga la página e intenta de nuevo.");
    const both = await Promise.allSettled([ask(6, full), ask(6, full)]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    await expect(ask(6, full)).rejects.toThrow("Ya pediste una corrección para este día.");
    await decide(eva, ana, [await day(4)], { decision: "accept" }, monday);
    await expect(ask(4, full)).rejects.toThrow("Este día ya está cerrado. Si hay un error, habla con tu supervisor.");
  });
});

describe("resolver lo que envió, en un paso", () => {
  test("aceptar conserva la marca que no cambia, anula las demás, agrega las nuevas y cierra", async () => {
    const { ana, ask, accept, day } = await setup();
    const before = await db.select().from(marks).orderBy(asc(marks.markedAt));
    await ask(4, [{ start: "08:00", end: "11:00" }, { start: "14:00", end: "16:00" }]);
    await accept(4);
    const four = await closed(ana, 4);
    expect(four.segments.map(({ start, end }) => [start, end])).toEqual([["08:00", "11:00"], ["14:00", "16:00"]]);
    expect(four).toMatchObject({
      status: "accepted", corrected: true, filledLater: false, version: 3, complete: true, minutes: 300, halfDays: 1, description: "Soporte",
    });
    expect(four.marks[0]).toMatchObject({ at: on(4, "08:00:20"), verifiedBy: ["Luis"] });
    const after = await db.select().from(marks).orderBy(asc(marks.markedAt));
    expect(after).toHaveLength(before.length + 3);
    expect(after.filter((m) => m.voidedBy).map((m) => m.id)).toEqual([before[1].id]);
    for (const added of after.filter((m) => m.correctionId))
      expect(added).toMatchObject({ location: null, distanceMeters: null, officeNetwork: null, deviceId: null, voidedBy: null });
    expect(await day(4)).toBeUndefined();
  });

  test("un día llenado suma recién al aceptarlo, con la jornada sugerida o la elegida", async () => {
    const { ana, ask, accept, day } = await setup();
    const long = [{ start: "08:00", end: "16:00" }];
    await ask(6, long);
    await ask(7, long);
    expect(await day(6)).toMatchObject({ minutes: 0, suggested: 2, halfDays: null });
    await accept(6);
    await accept(7, 1);
    expect(await closed(ana, 6)).toMatchObject({ status: "accepted", halfDays: 2, minutes: 480, filledLater: true });
    expect(await closed(ana, 7)).toMatchObject({ status: "accepted", halfDays: 1 });
    expect(await db.select({ decision: reviews.decision }).from(reviews)).toEqual([{ decision: "accept" }, { decision: "accept" }]);
  });

  test("acepta varios a la vez; si uno cambió, ninguno", async () => {
    const { ana, eva, ask, day } = await setup();
    for (const number of [6, 7, 8]) await ask(number, full);
    const seen = [await day(6), await day(7)];
    await withdrawCorrection(ana, seen[1].correction!.id, monday);
    await expect(decide(eva, ana, seen, { decision: "accept" }, monday)).rejects.toThrow("Un día cambió mientras lo revisabas.");
    expect((await day(6)).correction?.status).toBe("pending");
    await decide(eva, ana, [await day(6), await day(8)], { decision: "accept" }, monday);
    expect(await day(6)).toBeUndefined();
    expect(await day(8)).toBeUndefined();
  });

  test("aceptar que no vino cierra el día sin asistencia", async () => {
    const { ana, ask, accept } = await setup();
    await ask(5, []);
    await accept(5);
    expect(await closed(ana, 5)).toMatchObject({ status: "absent", segments: [], marks: [], corrected: true, halfDays: null });
    expect((await getToday(ana, on(5, "18:00:00")))?.marks).toEqual([]);
  });

  test("pedir que corrija exige decir qué, no toca las marcas y puede repetirse", async () => {
    const { ana, eva, ask, day, sendBack, accept } = await setup();
    const before = await db.select().from(marks);
    await ask(5, full);
    await expect(decide(eva, ana, [await day(5)], { decision: "observe", reason: "late" }, monday))
      .rejects.toThrow("Escribe qué debe corregir.");
    expect(await day(5)).toMatchObject({ status: "pending", correction: { status: "pending" } });
    await sendBack(5);
    expect(await db.select().from(marks)).toEqual(before);
    expect(await day(5)).toMatchObject({
      status: "observed", corrected: false, lastReview: { comment: "Ese día no te vi" },
      correction: { status: "rejected", comment: "Ese día no te vi" },
    });
    await ask(5, full, "Pregunta a Luis");
    expect(await day(5)).toMatchObject({ status: "answered", correction: { status: "pending" } });
    await sendBack(5, "¿A qué hora saliste?");
    await ask(5, [{ start: "08:00", end: "11:30" }]);
    await accept(5);
    expect(await closed(ana, 5)).toMatchObject({ status: "accepted", corrected: true });
    const logs = (await db.select().from(auditLogs)).map((log) => log.action).filter((a) => a.startsWith("correction"));
    expect(logs.sort()).toEqual([
      "correction.accept", "correction.reject", "correction.reject", "correction.request", "correction.request", "correction.request",
    ]);
  });

  test("solo un supervisor asignado, y una sola vez", async () => {
    const { admin, ana, eva, areaId, ask, day } = await setup();
    const raul = (await makeUser("supervisor")).id;
    await ask(5, full);
    const five = await day(5);
    for (const other of [raul, ana, admin])
      await expect(decide(other, ana, [five], { decision: "accept" }, monday)).rejects.toThrow("Este pasante ya no está asignado a ti.");
    await setAssignments(admin, raul, { internIds: [], areaIds: [areaId] });
    const both = await Promise.allSettled([
      decide(eva, ana, [five], { decision: "accept" }, monday),
      decide(raul, ana, [five], { decision: "observe", reason: "other", comment: "No" }, monday),
    ]);
    expect(both.filter((r) => r.status === "rejected")).toHaveLength(1);
    const [saved] = await db.select().from(corrections).where(eq(corrections.id, five.correction!.id));
    expect(saved).toMatchObject({ decidedAt: monday, status: both[0].status === "fulfilled" ? "accepted" : "rejected" });
    expect(await db.$count(reviews)).toBe(1);
  });
});

describe("días anteriores a la cuenta", () => {
  async function late() {
    const all = await setup();
    await db.update(interns).set({ startDate: "2026-12-28" }).where(eq(interns.userId, all.ana));
    const ask = (date: string) => requestCorrection(all.ana, date, { proposed: full, reason: "", description: "Redes", version: null }, monday);
    const pending = async () => (await getReview(all.eva, all.ana, undefined, monday))!.days;
    return { ...all, ask, pending };
  }

  test("retirarlo lo saca de la revisión", async () => {
    const { ana, ask, pending } = await late();
    await ask("2026-12-29");
    const [first] = await pending();
    expect(first).toMatchObject({
      date: "2026-12-29", filledLater: true, usual: true, schedule: [{ startTime: "08:00", endTime: "12:00" }],
    });
    await withdrawCorrection(ana, first.correction!.id, monday);
    expect((await pending())[0].date).toBe("2027-01-04");
  });

  test("aceptarlo guarda el horario, para que no cuente como horas de más", async () => {
    const { ana, eva, ask, pending } = await late();
    await ask("2026-12-29");
    await decide(eva, ana, [(await pending())[0]], { decision: "accept" }, monday);
    const [row] = await getReport(eva, { from: "2026-12-01", to: "2026-12-31" }, monday);
    expect(row.totals).toMatchObject({ attended: 1, halfDays: 1, unrecorded: 0, differenceMinutes: 0 });
    expect((await getCalendar(ana, "2026-12", monday))!.days.filter((d) => d.state).map((d) => [d.date.slice(8), d.state]))
      .toEqual([["28", "empty"], ["29", "accepted"], ["30", "empty"], ["31", "empty"]]);
  });
});

describe("qué hizo", () => {
  test("borrar el texto de un día con marcas es un cambio", async () => {
    const { ana, day, accept } = await setup();
    await setDescription(ana, "Soporte", "2027-01-05", on(5, "18:00:00"));
    const five = await day(5);
    await requestCorrection(ana, "2027-01-05", {
      proposed: [{ start: "08:00", end: null }], reason: "No fue eso", description: "", version: five.version,
    }, monday);
    await accept(5, 1);
    expect((await closed(ana, 5)).description).toBeNull();
  });
});

describe("lo que ve el pasante", () => {
  test("hoy muestra su horario, no que esté fuera de él", async () => {
    const { ana } = await setup();
    const own = await getOwnDay(ana, "2027-01-05", on(5, "09:00:00"));
    expect(own).toMatchObject({ isToday: true, day: { schedule: [{ startTime: "08:00", endTime: "12:00" }] } });
  });

  test("un domingo que no se pudo confirmar se cierra sin contar como falta", async () => {
    const { ana, eva, ask, day, sendBack } = await setup();
    await ask(10, full);
    expect(await day(10)).toMatchObject({ status: "pending", segments: [], schedule: [] });
    await sendBack(10);
    expect((await getOwnDay(ana, "2027-01-10", monday))?.day).toMatchObject({ status: "observed", visible: true });
    await respond(ana, await day(10), "Me equivoqué de día", monday);
    await decide(eva, ana, [await day(10)], { decision: "absent" }, monday);
    const [row] = await getReport(eva, { from: "2027-01-10", to: "2027-01-10" }, monday);
    expect(row.totals).toMatchObject({ absent: 0, attended: 0 });
  });

  test("una corrección fuera de las fechas de la pasantía también aparece en su historial", async () => {
    const { admin, ana, areaId, ask } = await setup();
    await saveIntern(admin, {
      userId: ana, areaId, career: "Sistemas", startDate: "2027-01-04", endDate: "2027-01-06", toleranceMinutes: 15,
      schedule: [{ weekday: 1, startTime: "08:00", endTime: "12:00" }],
    }, monday);
    await ask(8, full);
    expect((await getCalendar(ana, "2027-01", monday))?.days.find((d) => d.date === "2027-01-08"))
      .toMatchObject({ state: "review" });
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
    const { ana, ask, day } = await setup();
    await ask(5, full);
    const { correction, version } = await day(5);
    await withdrawCorrection(ana, correction!.id, monday);
    expect(await day(5)).toMatchObject({
      status: "pending", version: version + 1, corrected: false, correction: { status: "withdrawn" },
    });
    await expect(withdrawCorrection(ana, correction!.id, monday)).rejects.toThrow(GONE);
    await ask(5, [{ start: "08:00", end: "11:00" }]);
    expect(await db.$count(corrections)).toBe(2);
    const logs = (await db.select().from(auditLogs)).filter((log) => log.action === "correction.withdraw");
    expect(logs).toMatchObject([{ actorId: ana, entityId: correction!.id }]);
  });

  test("retirar lo reenviado vuelve a pedir la corrección", async () => {
    const { ana, ask, day, sendBack } = await setup();
    const state = async (date: string) =>
      (await getCalendar(ana, "2027-01", monday))!.days.find((d) => d.date === date)!.state;
    for (const [number, date] of [[6, "2027-01-06"], [5, "2027-01-05"]] as const) {
      await ask(number, full);
      await sendBack(number, "¿Seguro?");
      await ask(number, [{ start: "08:00", end: "11:00" }]);
      expect(await state(date)).toBe("review");
      await withdrawCorrection(ana, (await day(number)).correction!.id, monday);
      expect(await day(number)).toMatchObject({
        status: "observed", lastReview: { comment: "¿Seguro?", response: null, respondedAt: null },
      });
      expect(await state(date)).toBe("fix");
    }
  });

  test("retirar algo enviado después de responder conserva la respuesta", async () => {
    const { ana, ask, day, observe } = await setup();
    await observe(5);
    await respond(ana, await day(5), "Hubo paro", on(11, "09:00:00"));
    await ask(5, full);
    await withdrawCorrection(ana, (await day(5)).correction!.id, monday);
    expect(await day(5)).toMatchObject({ status: "answered", lastReview: { response: "Hubo paro" } });
  });

  test("no retira la de otra persona ni una ya resuelta", async () => {
    const { ana, accept, ask, day } = await setup();
    await ask(5, full);
    const { id } = (await day(5)).correction!;
    await expect(withdrawCorrection("otro", id, monday)).rejects.toThrow(GONE);
    await accept(5);
    await expect(withdrawCorrection(ana, id, monday)).rejects.toThrow(GONE);
    expect((await closed(ana, 5)).correction).toMatchObject({ status: "accepted" });
  });

  test("retirar y aceptar a la vez deja un solo resultado", async () => {
    const { ana, eva, ask, day } = await setup();
    await ask(5, full);
    const seen = await day(5);
    const both = await Promise.allSettled([
      withdrawCorrection(ana, seen.correction!.id, monday), decide(eva, ana, [seen], { decision: "accept" }, monday),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const five = await closed(ana, 5);
    expect(five.corrected).toBe(both[1].status === "fulfilled");
    expect(five.complete).toBe(five.corrected);
  });

  test("un domingo pedido por error deja de mostrarse", async () => {
    const { ana, ask, day } = await setup();
    await ask(10, full);
    await withdrawCorrection(ana, (await day(10)).correction!.id, monday);
    expect(await day(10)).toBeUndefined();
    expect((await getCalendar(ana, "2027-01", monday))?.days.find((d) => d.date === "2027-01-10")).toMatchObject({ state: null });
  });
});
