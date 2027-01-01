import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { corrections, marks } from "@/db/schema";
import { setAccountActive } from "@/server/accounts";
import { mark } from "@/server/attendance";
import { requestCorrection } from "@/server/corrections";
import { saveNote } from "@/server/notes";
import { saveArea, saveHoliday, saveIntern, setAssignments } from "@/server/organization";
import { decide, getReview } from "@/server/review";
import { getTeam, getTeamCalendar } from "@/server/team";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

const on = (day: number, time = "10:00") => new Date(`2027-01-${String(day).padStart(2, "0")}T${time}:00-04:00`);
const now = on(7);

/** Ana y Luis, de lunes a viernes desde el 4 (Ana entró el 1 a la pasantía). Eva supervisa a Ana. Es jueves 7 y el 6 fue feriado. */
async function setup() {
  const admin = (await makeUser("admin")).id;
  const eva = (await makeUser("supervisor", { name: "Eva" })).id;
  const oto = (await makeUser("viewer", { name: "Oto" })).id;
  const [ana, luis] = await Promise.all(["Ana", "Luis"].map(async (name) =>
    (await makeUser("intern", { name, createdAt: on(4, "07:00") })).id));
  for (const [userId, area, startDate] of [[ana, "Sistemas", "2027-01-01"], [luis, "Archivo", "2027-01-04"]])
    await saveIntern(admin, {
      userId, areaId: await saveArea(admin, { name: area, floor: "2" }), career: "x", startDate, toleranceMinutes: 15,
      schedule: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startTime: "08:00", endTime: "12:00" })),
    }, on(4, "07:00"));
  for (const viewer of [eva, oto]) await setAssignments(admin, viewer, { internIds: [ana], areaIds: [] });
  await saveHoliday(admin, { date: "2027-01-06", name: "Reyes" });
  const press = (internId: string, kind: "in" | "out", at: Date) =>
    mark(internId, { kind, requestId: crypto.randomUUID(), position: null, ip: null, deviceId: internId }, at);
  const work = async (internId: string, day: number) => {
    await press(internId, "in", on(day, "08:00"));
    await press(internId, "out", on(day, "12:00"));
  };
  return { admin, eva, oto, ana, luis, work, press };
}

test("resume hoy, el mes, las horas del mes y lo que falta revisar", async () => {
  const { admin, eva, ana, luis, work, press } = await setup();
  await work(ana, 4);
  await work(luis, 4);
  await work(ana, 5);
  const review = await getReview(eva, ana, undefined, now);
  await decide(eva, ana, [review!.days.find((day) => day.date === "2027-01-04")!], { decision: "accept" }, now);
  await press(ana, "in", on(7, "08:10"));

  const team = await getTeam(admin, now);
  expect(team.people.map(({ month, ...person }) => [person, month.slice(3, 8).map((day) => day.state)])).toEqual([
    [{ internId: ana, name: "Ana", areaName: "Sistemas", today: "in", at: "08:10", acceptedHours: 4, toReview: 1,
      segments: [{ start: "08:10", end: null, minutes: null }] },
      ["accepted", "review", "holiday", null, null]],
    [{ internId: luis, name: "Luis", areaName: "Archivo", today: "waiting", at: null, acceptedHours: 0, toReview: 2, segments: [] },
      ["review", "empty", "holiday", null, null]],
  ]);
  for (const { month } of team.people) {
    expect(month).toHaveLength(31);
    expect([month[0].date, month[30].date]).toEqual(["2027-01-01", "2027-01-31"]);
  }
  expect(team.attendance).toEqual([
    { date: "2027-01-04", present: 2, expected: 2 }, { date: "2027-01-05", present: 1, expected: 2 },
    { date: "2027-01-07", present: 1, expected: 2 },
  ]);
  expect(team.areas).toEqual([{ name: "Archivo", acceptedHours: 0 }, { name: "Sistemas", acceptedHours: 4 }]);
});

test("cada rol ve solo a quienes le tocan", async () => {
  const { admin, eva, oto, ana, luis } = await setup();
  const staff = (await makeUser("staff")).id;
  const seen = async (viewer: string) => [
    (await getTeam(viewer, now)).people.map((person) => person.name),
    (await getTeamCalendar(viewer, ana, "2027-01", now))?.name ?? null,
    (await getTeamCalendar(viewer, luis, "2027-01", now))?.name ?? null,
  ];
  expect(await seen(admin)).toEqual([["Ana", "Luis"], "Ana", "Luis"]);
  for (const viewer of [eva, oto]) expect(await seen(viewer)).toEqual([["Ana"], "Ana", null]);
  for (const viewer of [staff, ana]) expect(await seen(viewer)).toEqual([[], null, null]);
  await setAccountActive(admin, eva, false, now);
  expect(await seen(eva)).toEqual([[], null, null]);
  expect(await getTeam(staff, now)).toEqual({ people: [], attendance: [], areas: [] });
});

test("el calendario del equipo no muestra notas ni días anteriores que nadie envió", async () => {
  const { eva, ana } = await setup();
  await saveNote(ana, "2027-01-04", "Secreto");
  const first = async () => (await getTeamCalendar(eva, ana, "2027-01", now))!;
  expect((await first()).days).toHaveLength(31);
  expect((await first()).days[0].state).toBeNull();
  expect(JSON.stringify([await first(), await getTeam(eva, now)])).not.toContain("Secreto");
  await requestCorrection(ana, "2027-01-01", {
    proposed: [{ start: "08:00", end: "12:00" }], reason: "", description: "Redes", version: null,
  }, now);
  expect((await first()).days[0]).toMatchObject({ state: "review", filledLater: true });
});

test("los tramos de hoy no cuentan una marca anulada, y un inactivo conserva su calendario", async () => {
  const { admin, ana, press } = await setup();
  await press(ana, "in", on(7, "08:10"));
  const [{ workdayId }] = await db.select().from(marks);
  const [correction] = await db.insert(corrections)
    .values({ workdayId, proposed: [], reason: "x", status: "accepted", createdAt: now }).returning();
  await db.update(marks).set({ voidedBy: correction.id });
  expect((await getTeam(admin, now)).people[0].segments).toEqual([]);
  await setAccountActive(admin, ana, false, on(10));
  expect((await getTeam(admin, on(10))).people.map((person) => person.name)).toEqual(["Luis"]);
  expect((await getTeamCalendar(admin, ana, "2027-01", on(10)))?.name).toBe("Ana");
});

test("si el mes comenzó esta semana, también trae los días desde el lunes, sin sumar sus horas", async () => {
  const { admin } = await setup();
  const { people } = await getTeam(admin, on(2, "10:00"));
  expect(people[0].month.slice(0, 5).map(({ date }) => date)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
  expect(people[0].acceptedHours).toBe(0);
});
