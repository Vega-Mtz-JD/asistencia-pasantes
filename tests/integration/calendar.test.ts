import { beforeEach, describe, expect, test } from "vitest";
import { mark } from "@/server/attendance";
import { listAlerts } from "@/server/alerts";
import { getCalendar } from "@/server/calendar";
import { requestCorrection } from "@/server/corrections";
import { getIntern, saveArea, saveHoliday, saveIntern, setAssignments } from "@/server/organization";
import { getReport } from "@/server/reports";
import { decide, getOwnDay, getReview, listReviewable } from "@/server/review";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

const on = (day: number, time = "10:00:00") => new Date(`2027-01-${String(day).padStart(2, "0")}T${time}-04:00`);
const now = on(18);

/** Ana empezó el 4 pero su cuenta es del 12. Hoy es lunes 18. */
async function setup({ endDate }: { endDate?: string } = {}) {
  const admin = (await makeUser("admin")).id;
  const ana = (await makeUser("intern", { name: "Ana", createdAt: on(12, "07:00:00") })).id;
  const eva = (await makeUser("supervisor", { name: "Eva" })).id;
  const areaId = await saveArea(admin, { name: "Sistemas", floor: "2" });
  await saveIntern(admin, {
    userId: ana, areaId, career: "Sistemas", startDate: "2027-01-04", endDate, toleranceMinutes: 15,
    schedule: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startTime: "08:00", endTime: "12:00" })),
  }, on(12, "07:30:00"));
  await setAssignments(admin, eva, { internIds: [ana], areaIds: [] });
  const send = (kind: "in" | "out", at: Date) =>
    mark(ana, { kind, requestId: crypto.randomUUID(), position: null, ip: null, deviceId: "x" }, at);
  const states = async () => Object.fromEntries((await getCalendar(ana, "2027-01", now))!.days
    .filter((day) => day.state).map((day) => [Number(day.date.slice(8)), day.state]));
  return { admin, ana, eva, send, states };
}

describe("calendario del pasante", () => {
  test("trae todo el mes, con los días anteriores a la cuenta por llenar", async () => {
    const { admin, ana, send, states } = await setup();
    await saveHoliday(admin, { date: "2027-01-22", name: "Estado Plurinacional" });
    await send("in", on(12, "08:00:00"));
    await send("out", on(12, "12:00:00"));
    await send("in", on(13, "08:00:00"));
    expect(await states()).toEqual({
      4: "empty", 5: "empty", 6: "empty", 7: "empty", 8: "empty", 11: "empty",
      12: "review", 13: "fix", 14: "empty", 15: "empty", 22: "holiday",
    });
    const { days, since } = (await getCalendar(ana, "2027-01", now))!;
    expect(days).toHaveLength(31);
    expect(since).toBe("2027-01-04");
    expect(days[11]).toMatchObject({ date: "2027-01-12", suggested: 1, halfDays: null, filledLater: false });
    expect(days[21]).toMatchObject({ holiday: "Estado Plurinacional" });
  });

  test("esos días no molestan al supervisor", async () => {
    const { ana, eva } = await setup();
    await getCalendar(ana, "2027-01", now);
    expect((await listReviewable(eva, now))[0].pending).toBe(4);
    expect((await getReview(eva, ana, undefined, now))!.days[0].date).toBe("2027-01-12");
    expect(JSON.stringify(await listAlerts(eva, now))).not.toContain("2027-01-08");
    const [row] = await getReport(eva, { from: "2027-01-01", to: "2027-01-31" }, now);
    expect(row.totals.unrecorded).toBe(4);
  });

  test("un horario nuevo no inventa días que ya pasaron", async () => {
    const { admin, ana, states } = await setup();
    await getCalendar(ana, "2027-01", now);
    const { areaId } = (await getIntern(ana))!;
    await saveIntern(admin, {
      userId: ana, areaId, career: "Sistemas", startDate: "2027-01-04", toleranceMinutes: 15,
      schedule: [1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, startTime: "08:00", endTime: "12:00" })),
    }, now);
    const after = await states();
    expect(after[16]).toBeUndefined();
    expect(after[9]).toBe("empty");
  });

  test("fuera de la pasantía no espera a nadie", async () => {
    const { ana, states } = await setup({ endDate: "2027-01-13" });
    expect(Object.keys(await states()).map(Number)).toEqual([4, 5, 6, 7, 8, 11, 12, 13]);
    expect(await getCalendar("otro", "2027-01", now)).toBeNull();
    expect((await getCalendar(ana, "2026-12", now))!.days.every((day) => day.state === null)).toBe(true);
  });

  test("se abre desde el inicio de la pasantía, no antes", async () => {
    const { ana } = await setup();
    expect(await getOwnDay(ana, "2027-01-04", now)).toEqual({ day: null, isToday: false });
    expect(await getOwnDay(ana, "2027-01-03", now)).toBeNull();
    await requestCorrection(ana, "2027-01-04", {
      proposed: [{ start: "08:00", end: "12:00" }], reason: "No tenía cuenta", description: "Redes", version: null,
    }, now);
    expect((await getCalendar(ana, "2027-01", now))!.days[3]).toMatchObject({ state: "review", filledLater: true });
  });

  test("muestra qué pidió el supervisor", async () => {
    const { ana, eva, send } = await setup();
    await send("in", on(12, "08:00:00"));
    const [day] = (await getReview(eva, ana, undefined, now))!.days;
    await decide(eva, ana, [day], { decision: "observe", reason: "other", comment: "Falta la salida" }, now);
    expect((await getCalendar(ana, "2027-01", now))!.days[11]).toMatchObject({ state: "fix", comment: "Falta la salida" });
  });
});
