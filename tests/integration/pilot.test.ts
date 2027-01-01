import { beforeEach, expect, test } from "vitest";
import { mark } from "@/server/attendance";
import { decideCorrection, requestCorrection, withdrawCorrection } from "@/server/corrections";
import { saveOffice } from "@/server/office";
import { saveArea, saveHoliday, saveIntern, setAssignments } from "@/server/organization";
import { describePilot, pilotSummary } from "@/server/pilot";
import { decide, getOwnDay, getReview } from "@/server/review";
import { verify } from "@/server/verifications";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

const on = (day: number, time = "10:00") => new Date(`2027-01-${String(day).padStart(2, "0")}T${time}:00-04:00`);
const HERE = { latitude: -16.5, longitude: -68.13, accuracy: 10 };
const week = { from: "2027-01-04", to: "2027-01-08" };

async function setup() {
  const admin = (await makeUser("admin")).id;
  const eva = (await makeUser("supervisor")).id;
  const luis = (await makeUser("staff")).id;
  const ana = (await makeUser("intern", { name: "Ana Secreta", createdAt: on(4, "07:00") })).id;
  const areaId = await saveArea(admin, { name: "Sistemas", floor: "2" });
  await saveOffice(admin, { coordinates: "-16.5, -68.13", radiusMeters: 100, networks: [] });
  await saveIntern(admin, {
    userId: ana, areaId, career: "x", startDate: "2027-01-04", toleranceMinutes: 15,
    schedule: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startTime: "08:00", endTime: "12:00" })),
  }, on(4, "07:00"));
  await setAssignments(admin, eva, { internIds: [ana], areaIds: [] });
  const send = (day: number, kind: "in" | "out", time: string, position: unknown) =>
    mark(ana, { kind, requestId: crypto.randomUUID(), position, ip: null, deviceId: "x" }, on(day, time));
  const day = async (number: number, now: Date) =>
    (await getReview(eva, ana, "2027-01", now))!.days.find((d) => Number(d.date.slice(8)) === number)!;
  const ask = async (number: number, now: Date) => {
    const date = `2027-01-0${number}`;
    await requestCorrection(ana, date, {
      proposed: [{ start: "08:00", end: "11:00" }], reason: "x", version: (await getOwnDay(ana, date, now))?.day?.version ?? null,
    }, now);
    return (await day(number, now)).correction!.id;
  };
  return { admin, eva, luis, ana, send, day, ask };
}

test("una semana conocida", async () => {
  const { admin, eva, luis, ana, send, day, ask } = await setup();
  // 4: completo y verificado, con una corrección retirada. 5: se olvidó la salida y la corrigió.
  await send(4, "in", "08:00", HERE);
  await verify(luis, ana, on(4, "08:05"));
  await send(4, "out", "12:00", { ...HERE, latitude: -16.6 });
  await send(5, "in", "08:10", null);
  await verify(luis, ana, on(5, "08:15"));
  // 6: feriado. 7: sin registro, que resultó justificado. 8: sin registro y nadie lo decidió.
  await saveHoliday(admin, { date: "2027-01-06", name: "Feriado" });
  await withdrawCorrection(ana, await ask(4, on(5)), on(5));
  await decideCorrection(eva, await ask(5, on(6)), { accept: true }, on(6));
  await decide(eva, ana, [await day(4, on(6))], { decision: "accept" }, on(6));
  await decide(eva, ana, [await day(5, on(9))], { decision: "accept" }, on(9));
  await decide(eva, ana, [await day(7, on(9))], { decision: "justify" }, on(9));

  const summary = await pilotSummary(week, on(11));
  expect(summary).toEqual({
    people: 1, days: 3, clean: 1, corrected: 1, incomplete: 1, verified: 2,
    marks: { office: 1, far: 1, imprecise: 0, none: 1, unknown: 0 },
    closed: 3, open: 1, medianReviewDays: 2,
  });
  const text = describePilot(summary);
  expect(text).not.toContain("Ana");
  expect(text).toContain("Con llegada y salida, sin corregir: 1 de 3 (33 %)");
  expect(text).toContain("no los compartas");
});

test("reabrir no cambia cuándo se revisó por primera vez", async () => {
  const { eva, ana, send, day } = await setup();
  await send(4, "in", "08:00", HERE);
  await send(4, "out", "12:00", HERE);
  await decide(eva, ana, [await day(4, on(5))], { decision: "accept" }, on(5));
  await decide(eva, ana, [await day(4, on(8))], { decision: "reopen", comment: "x" }, on(8));
  await decide(eva, ana, [await day(4, on(8))], { decision: "accept" }, on(8));
  expect(await pilotSummary({ from: "2027-01-04", to: "2027-01-04" }, on(11))).toMatchObject({ closed: 1, medianReviewDays: 1 });
});

test("sin datos en esas fechas lo dice, sin dividir entre cero", async () => {
  await setup();
  const summary = await pilotSummary({ from: "2026-12-01", to: "2026-12-05" }, on(11));
  expect(summary).toMatchObject({ people: 0, days: 0, medianReviewDays: null });
  expect(describePilot(summary)).toBe("No hay datos en esas fechas.");
});
