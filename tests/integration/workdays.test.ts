import { asc, eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { marks, workdays } from "@/db/schema";
import { setAccountActive } from "@/server/accounts";
import { mark } from "@/server/attendance";
import { getCalendar } from "@/server/calendar";
import { removeHoliday, saveArea, saveHoliday, saveIntern, type InternInput } from "@/server/organization";
import { syncWorkdays } from "@/server/workdays";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

/** Un momento de enero de 2027 en La Paz. El 4 es lunes. */
const on = (day: number, time = "10:00") => new Date(`2027-01-${String(day).padStart(2, "0")}T${time}:00-04:00`);
const block = (weekday: number) => ({ weekday, startTime: "08:00", endTime: "12:00" });

async function setup() {
  const admin = await makeUser("admin");
  const ana = await makeUser("intern", { createdAt: on(4, "07:00") });
  const areaId = await saveArea(admin.id, { name: "Sistemas", floor: "2" });
  const input: InternInput = {
    userId: ana.id, areaId, career: "Sistemas", startDate: "2027-01-04", toleranceMinutes: 15,
    schedule: [1, 2, 3, 4, 5].map(block),
  };
  await saveIntern(admin.id, input, on(4));
  const save = (patch: Partial<InternInput>, now: Date) => saveIntern(admin.id, { ...input, ...patch }, now);
  const sync = (now: Date) => db.transaction((tx) => syncWorkdays(tx, ana.id, now));
  /** Días con estado, en orden: "5 empty". */
  const shown = async (now: Date) =>
    (await getCalendar(ana.id, "2027-01", now))!.days
      .filter((day) => day.state).map((day) => `${Number(day.date.slice(8))} ${day.state}`);
  const rows = () => db.select().from(workdays).where(eq(workdays.internId, ana.id)).orderBy(asc(workdays.date));
  return { admin, ana: ana.id, save, sync, shown, rows };
}

const arrive = (internId: string, now: Date) =>
  mark(internId, { kind: "in", requestId: crypto.randomUUID(), position: null, ip: null, deviceId: "x" }, now);

test("guarda los días esperados hasta ayer, con su horario y sin duplicar", async () => {
  const { sync, rows } = await setup();
  await Promise.all([sync(on(8)), sync(on(8))]);
  await sync(on(8, "18:00"));
  expect((await rows()).map((row) => row.date)).toEqual(["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"]);
  expect((await rows())[0]).toMatchObject({
    status: "pending", version: 1,
    schedule: { toleranceMinutes: 15, blocks: [{ startTime: "08:00", endTime: "12:00" }] },
  });
});

test("un día con marcas las conserva y recibe su horario; un domingo no tiene horario", async () => {
  const { ana, sync, rows } = await setup();
  await arrive(ana, on(5));
  await arrive(ana, on(10));
  await sync(on(12));
  const all = await rows();
  expect(all.find((row) => row.date === "2027-01-05")?.schedule?.blocks).toHaveLength(1);
  expect(all.find((row) => row.date === "2027-01-10")?.schedule).toBeNull();
  expect(await db.select().from(marks)).toHaveLength(2);
});

test("los días anteriores a completar sus datos no cuentan, ni se fija un horario corregido enseguida", async () => {
  const admin = (await makeUser("admin")).id;
  const ana = (await makeUser("intern", { createdAt: on(4, "07:00") })).id;
  const areaId = await saveArea(admin, { name: "Sistemas", floor: "2" });
  const input = { userId: ana, areaId, career: "x", startDate: "2027-01-04", toleranceMinutes: 15 };
  await saveIntern(admin, { ...input, schedule: [1, 2, 3].map(block) }, on(7, "22:55"));
  // En UTC ya es el 8.
  await saveIntern(admin, { ...input, schedule: [1, 2, 3, 4, 5].map(block) }, on(7, "23:00"));
  await getCalendar(ana, "2027-01", on(9));
  const rows = await db.select().from(workdays).orderBy(asc(workdays.date));
  expect(rows.map((day) => [day.date, day.schedule?.blocks.length])).toEqual([["2027-01-07", 1], ["2027-01-08", 1]]);
});

test("cambiar el horario no altera los días que ya pasaron", async () => {
  const { save, shown } = await setup();
  await save({ schedule: [block(1)] }, on(8));
  expect(await shown(on(19))).toEqual(["4 empty", "5 empty", "6 empty", "7 empty", "11 empty", "18 empty"]);
});

test("un feriado agregado tarde libera el día, y quitarlo lo devuelve", async () => {
  const { admin, shown } = await setup();
  expect(await shown(on(7))).toEqual(["4 empty", "5 empty", "6 empty"]);
  await saveHoliday(admin.id, { date: "2027-01-06", name: "Reyes" });
  expect(await shown(on(7))).toEqual(["4 empty", "5 empty", "6 holiday"]);
  await removeHoliday(admin.id, "2027-01-06");
  expect(await shown(on(7))).toEqual(["4 empty", "5 empty", "6 empty"]);
});

test("adelantar el fin oculta los días siguientes, y extenderlo los devuelve", async () => {
  const { save, shown } = await setup();
  await save({ endDate: "2027-01-05" }, on(8));
  expect(await shown(on(8))).toEqual(["4 empty", "5 empty"]);
  await save({ endDate: "2027-06-30" }, on(8));
  expect(await shown(on(8))).toEqual(["4 empty", "5 empty", "6 empty", "7 empty"]);
});

test("una cuenta desactivada no acumula días", async () => {
  const { admin, ana, shown } = await setup();
  await setAccountActive(admin.id, ana, false, on(6));
  expect(await shown(on(12))).toEqual(["4 empty", "5 empty"]);
  await setAccountActive(admin.id, ana, true, on(13));
  expect(await shown(on(15))).toEqual(["4 empty", "5 empty", "13 empty", "14 empty"]);
});

test("un día cerrado como ausencia se ve, pero no suma horas", async () => {
  const { ana, sync, shown } = await setup();
  await arrive(ana, on(5, "08:00"));
  await mark(ana, { kind: "out", requestId: crypto.randomUUID(), position: null, ip: null, deviceId: "x" }, on(5, "12:00"));
  await sync(on(6));
  expect(await shown(on(6))).toEqual(["4 empty", "5 review"]);
  await db.update(workdays).set({ status: "absent" });
  const month = await getCalendar(ana, "2027-01", on(6));
  expect(month?.total).toEqual({ hours: 0, days: 0 });
  expect(await shown(on(6))).toEqual(["4 closed", "5 closed"]);
});

test("desactivar a un pasante el día que trabajó conserva el horario de ese día", async () => {
  const { admin, ana, rows } = await setup();
  await arrive(ana, on(8));
  await setAccountActive(admin.id, ana, false, on(8, "18:00"));
  expect((await rows()).find((row) => row.date === "2027-01-08")?.schedule)
    .toEqual({ toleranceMinutes: 15, blocks: [{ startTime: "08:00", endTime: "12:00" }] });
});

test("desactivarlo sin que haya marcado ese día no crea el día", async () => {
  const { admin, ana, rows } = await setup();
  await setAccountActive(admin.id, ana, false, on(8, "18:00"));
  expect((await rows()).at(-1)?.date).toBe("2027-01-07");
});
