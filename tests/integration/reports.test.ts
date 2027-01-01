import { beforeEach, describe, expect, test } from "vitest";
import { db } from "@/db";
import { marks, user, workdays } from "@/db/schema";
import type { ReviewStatus } from "@/lib/day";
import { totalsOf } from "@/lib/report";
import { setAccountActive } from "@/server/accounts";
import { requestCorrection } from "@/server/corrections";
import { removeHoliday, saveArea, saveHoliday, saveIntern, setAssignments, type InternInput } from "@/server/organization";
import { getFilters, getInternDays, getReport } from "@/server/reports";
import { decide, getOwnDay } from "@/server/review";
import { eq } from "drizzle-orm";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

const at = (day: number, time: string) => new Date(`2027-01-${String(day).padStart(2, "0")}T${time}:00-04:00`);
/** Lunes 11: la semana del 4 al 8 ya terminó. */
const monday = at(11, "10:00");
const january = { from: "2027-01-01", to: "2027-01-31" };
const block = (weekday: number) => ({ weekday, startTime: "08:00", endTime: "12:00" });

/** Guarda un día con sus horas: "08:02-12:05". */
async function seed(internId: string, day: number, status: ReviewStatus, ...times: string[]) {
  const date = `2027-01-${String(day).padStart(2, "0")}`;
  const [row] = await db.insert(workdays).values({ internId, date, status })
    .onConflictDoUpdate({ target: [workdays.internId, workdays.date], set: { status } }).returning();
  for (const time of times) {
    const [start, end] = time.split("-");
    await db.insert(marks).values([
      { workdayId: row.id, kind: "in" as const, markedAt: at(day, start), requestId: crypto.randomUUID() },
      ...(end ? [{ workdayId: row.id, kind: "out" as const, markedAt: at(day, end), requestId: crypto.randomUUID() }] : []),
    ]);
  }
  return date;
}

async function setup() {
  const admin = (await makeUser("admin")).id;
  const eva = (await makeUser("supervisor", { name: "Eva" })).id;
  const oto = (await makeUser("viewer", { name: "Oto" })).id;
  const systems = await saveArea(admin, { name: "Sistemas", floor: "2" });
  const legal = await saveArea(admin, { name: "Legal", floor: "1" });
  const base = { career: "x", startDate: "2027-01-04", toleranceMinutes: 15, schedule: [1, 2, 3, 4, 5].map(block) };
  const intern = async (name: string, areaId: string) => {
    const { id } = await makeUser("intern", { name, createdAt: at(4, "07:00") });
    await saveIntern(admin, { ...base, userId: id, areaId }, at(4, "07:00"));
    return id;
  };
  const ana = await intern("Ana", systems);
  const luis = await intern("Luis", legal);
  const change = (patch: Partial<InternInput>, now: Date) =>
    saveIntern(admin, { ...base, userId: ana, areaId: systems, ...patch }, now);
  const names = async (viewer: string, filter = {}) =>
    (await getReport(viewer, { ...january, ...filter }, monday)).map((row) => row.name);
  const anaRow = async (now = monday) =>
    (await getReport(admin, { ...january, internId: ana }, now))[0];
  return { admin, eva, oto, systems, legal, ana, luis, change, names, anaRow };
}

async function seedWeek(ana: string) {
  await seed(ana, 4, "accepted", "08:02-12:05");
  await seed(ana, 5, "accepted", "08:20-12:00");
  await seed(ana, 6, "absent");
  await seed(ana, 7, "justified");
  await seed(ana, 8, "pending", "08:15-12:00");
}

describe("a quién ve cada persona", () => {
  test("administrador a todos; supervisor y observador a sus asignados", async () => {
    const { admin, eva, oto, legal, ana, luis, names } = await setup();
    expect(await names(admin)).toEqual(["Ana", "Luis"]);
    expect(await names(eva)).toEqual([]);
    await setAssignments(admin, eva, { internIds: [ana], areaIds: [] });
    await setAssignments(admin, oto, { internIds: [], areaIds: [legal] });
    expect(await names(eva)).toEqual(["Ana"]);
    expect(await names(oto)).toEqual(["Luis"]);
    expect(await getInternDays(oto, luis, january, monday)).not.toBeNull();
    expect(await getInternDays(oto, ana, january, monday)).toBeNull();
    await setAssignments(admin, eva, { internIds: [], areaIds: [] });
    expect(await names(eva)).toEqual([]);
  });

  test("funcionario, pasante y cuentas desactivadas no ven nada", async () => {
    const { admin, oto, legal, ana, luis, names } = await setup();
    await setAssignments(admin, oto, { internIds: [], areaIds: [legal] });
    await db.update(user).set({ active: false }).where(eq(user.id, oto));
    for (const id of [oto, ana, (await makeUser("staff")).id, "no-existe"]) {
      expect(await names(id)).toEqual([]);
      expect(await getInternDays(id, luis, january, monday)).toBeNull();
      expect(await getFilters(id)).toEqual({ areas: [], interns: [] });
    }
  });

  test("pedir algo ajeno es igual que pedir algo que no existe", async () => {
    const { admin, eva, legal, systems, ana, luis, names } = await setup();
    await setAssignments(admin, eva, { internIds: [ana], areaIds: [] });
    for (const filter of [{ internId: luis }, { internId: "nada" }, { areaId: legal }, { areaId: "nada" }])
      expect(await names(eva, filter)).toEqual([]);
    expect(await names(eva, { areaId: systems, internId: ana })).toEqual(["Ana"]);
    expect(await getFilters(eva)).toEqual({
      areas: [{ id: systems, name: "Sistemas" }], interns: [{ id: ana, name: "Ana", areaId: systems, active: true }],
    });
  });
});

describe("cuentas", () => {
  test("una semana da los mismos totales que la regla", async () => {
    const { ana, admin, anaRow } = await setup();
    await seedWeek(ana);
    const row = await anaRow();
    expect(row).toMatchObject({ areaName: "Sistemas", active: true, reviewedThrough: "2027-01-07" });
    expect(row.totals).toEqual({
      attended: 3, absent: 1, justified: 1, unrecorded: 0, lateDays: 1, lateMinutes: 20,
      acceptedMinutes: 463, openMinutes: 225, differenceMinutes: -257, openDays: 1, halfDays: 2, fullDays: 0,
    });
    expect(row.totals).toEqual(totalsOf(row.days));
    const detail = (await getInternDays(admin, ana, january, monday))!;
    expect(detail.row).toEqual(row);
    expect(detail.days.map((day) => day.date)).toEqual(row.days.map((day) => day.date));
  });

  test("solo entran los días del rango, nunca hoy", async () => {
    const { ana, admin } = await setup();
    await seedWeek(ana);
    await seed(ana, 11, "pending", "08:00-09:00");
    const dates = async (from: string, to: string) =>
      (await getReport(admin, { from, to, internId: ana }, monday))[0].days.map((day) => Number(day.date.slice(8)));
    expect(await dates("2027-01-05", "2027-01-06")).toEqual([5, 6]);
    expect(await dates("2027-01-08", "2027-01-11")).toEqual([8]);
    expect((await getInternDays(admin, ana, { from: "2027-01-08", to: "2027-01-11" }, monday))!.days).toHaveLength(1);
  });

  test("cada día usa el horario que regía", async () => {
    const { ana, change, anaRow } = await setup();
    await seed(ana, 5, "pending", "08:30-12:00");
    await change({ schedule: [{ weekday: 5, startTime: "09:00", endTime: "11:00" }] }, at(7, "07:00"));
    await seed(ana, 8, "pending", "09:05-11:00");
    const row = await anaRow();
    expect(row.days.map((day) => [Number(day.date.slice(8)), day.schedule?.blocks[0].startTime]))
      .toEqual([[4, "08:00"], [5, "08:00"], [6, "08:00"], [8, "09:00"]]);
    expect(row.totals).toMatchObject({ lateDays: 1, lateMinutes: 30, unrecorded: 2 });
  });

  test("un feriado o el fin de la pasantía, aunque se guarden después", async () => {
    const { ana, admin, change, anaRow } = await setup();
    await seed(ana, 5, "accepted", "09:00-12:00");
    expect((await anaRow()).totals).toMatchObject({ unrecorded: 4, lateDays: 1, differenceMinutes: -60 });
    await saveHoliday(admin, { date: "2027-01-05", name: "Feriado" });
    await saveHoliday(admin, { date: "2027-01-06", name: "Feriado" });
    expect((await anaRow()).totals).toMatchObject({ unrecorded: 3, lateDays: 0, differenceMinutes: 180 });
    await removeHoliday(admin, "2027-01-05");
    await change({ endDate: "2027-01-04" }, monday);
    expect((await anaRow()).totals).toMatchObject({ attended: 1, unrecorded: 1, lateDays: 0, differenceMinutes: 180 });
  });

  test("las marcas anuladas por una corrección no suman", async () => {
    const { ana, admin, eva, anaRow } = await setup();
    await setAssignments(admin, eva, { internIds: [ana], areaIds: [] });
    await seed(ana, 5, "pending", "08:00-09:00");
    const day = (await getOwnDay(ana, "2027-01-05", monday))!.day!;
    await requestCorrection(ana, "2027-01-05", {
      proposed: [{ start: "08:00", end: "12:00" }], reason: "x", version: day.version,
    }, monday);
    const asked = (await getOwnDay(ana, "2027-01-05", monday))!.day!;
    await decide(eva, ana, [asked], { decision: "accept" }, monday);
    expect((await anaRow()).totals).toMatchObject({ acceptedMinutes: 240, openMinutes: 0 });
  });

  test("un pasante desactivado sigue si tiene días; uno activo aparece aunque no tenga", async () => {
    const { admin, ana, luis, names } = await setup();
    await setAccountActive(admin, ana, false, at(6, "18:00"));
    await setAccountActive(admin, luis, false, at(4, "18:00"));
    expect(await names(admin)).toEqual(["Ana"]);
    expect((await getInternDays(admin, luis, january, monday))?.days).toEqual([]);
    await setAccountActive(admin, luis, true, monday);
    expect((await getReport(admin, january, monday)).map((row) => [row.name, row.active, row.days.length]))
      .toEqual([["Ana", false, 2], ["Luis", true, 0]]);
  });
});

test("40 pasantes por un año responden rápido", async () => {
  const { admin, systems } = await setup();
  const people = await Promise.all(Array.from({ length: 40 }, () => makeUser("intern", { createdAt: at(4, "07:00") })));
  const schedule = [1, 2, 3, 4, 5].map(block);
  for (const { id } of people)
    await saveIntern(admin, { userId: id, areaId: systems, career: "x", startDate: "2027-01-04", toleranceMinutes: 15, schedule }, at(4, "07:00"));
  const now = new Date("2027-12-31T10:00:00-04:00");
  const range = { from: "2027-01-01", to: "2027-12-31" };
  await getReport(admin, range, now);
  const saved = await db.select({ id: workdays.id, date: workdays.date }).from(workdays);
  const rows = saved.flatMap(({ id, date }) => (["in", "out"] as const).map((kind) => ({
    workdayId: id, kind, markedAt: new Date(`${date}T${kind === "in" ? "08:00" : "12:00"}:00-04:00`), requestId: crypto.randomUUID(),
  })));
  for (let i = 0; i < rows.length; i += 5000) await db.insert(marks).values(rows.slice(i, i + 5000));
  const start = performance.now();
  const report = await getReport(admin, range, now);
  expect(performance.now() - start).toBeLessThan(2000);
  expect(report.at(-1)!.totals.attended).toBeGreaterThan(250);
}, 30_000);
