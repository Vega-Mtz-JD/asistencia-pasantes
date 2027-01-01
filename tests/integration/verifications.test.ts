import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { verifications } from "@/db/schema";
import { setAccountActive } from "@/server/accounts";
import { getToday, mark } from "@/server/attendance";
import { saveArea, saveIntern } from "@/server/organization";
import { getScanned, listVerified, verify } from "@/server/verifications";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

const at = (time: string, date = "2027-01-05") => new Date(`${date}T${time}:00-04:00`);
const send = (internId: string, kind: "in" | "out", now: Date) =>
  mark(internId, { kind, requestId: crypto.randomUUID(), position: null, ip: null, deviceId: "x" }, now);

async function setup() {
  const admin = await makeUser("admin");
  const ana = await makeUser("intern", { name: "Ana Quispe" });
  const luis = await makeUser("staff", { name: "Luis" });
  const eva = await makeUser("supervisor", { name: "Eva" });
  const areaId = await saveArea(admin.id, { name: "Sistemas", floor: "2" });
  await saveIntern(admin.id, {
    userId: ana.id, areaId, career: "Sistemas", startDate: "2027-01-04", toleranceMinutes: 15,
    schedule: [{ weekday: 2, startTime: "08:00", endTime: "12:00" }],
  });
  return { admin: admin.id, ana: ana.id, luis: luis.id, eva: eva.id };
}

test("confirma la última marca de hoy, una vez por persona", async () => {
  const { ana, luis, eva } = await setup();
  const arrival = await send(ana, "in", at("08:02"));
  expect(await getScanned(ana, luis, at("08:04"))).toEqual({
    name: "Ana Quispe", areaName: "Sistemas", last: arrival, verifiedAt: null,
  });
  const both = await Promise.all([verify(luis, ana, at("08:05")), verify(luis, ana, at("08:05"))]);
  expect(both).toEqual([{ at: at("08:05") }, { at: at("08:05") }]);
  expect(await verify(luis, ana, at("08:09"))).toEqual({ at: at("08:05") });
  await verify(eva, ana, at("08:10"));
  expect(await db.select().from(verifications)).toHaveLength(2);
  expect((await getToday(ana, at("08:11")))?.marks[0].verifiedBy).toEqual(["Luis", "Eva"]);
  expect((await getScanned(ana, luis, at("08:11")))?.verifiedAt).toEqual(at("08:05"));

  await send(ana, "out", at("12:00"));
  expect((await getScanned(ana, luis, at("12:01")))?.verifiedAt).toBeNull();
  await verify(luis, ana, at("12:01"));
  expect((await getToday(ana, at("12:02")))?.marks.map((m) => m.verifiedBy)).toEqual([["Luis", "Eva"], ["Luis"]]);
});

test("sin marca hoy no hay qué verificar, aunque ayer haya marcado", async () => {
  const { ana, luis } = await setup();
  await send(ana, "in", at("08:00", "2027-01-04"));
  expect((await getScanned(ana, luis, at("08:00")))?.last).toBeNull();
  await expect(verify(luis, ana, at("08:00"))).rejects.toThrow("Ana todavía no marcó hoy. Pídele que marque primero.");
});

test("nadie se verifica a sí mismo ni a una cuenta desactivada o inexistente", async () => {
  const { admin, ana, luis } = await setup();
  await send(ana, "in", at("08:00"));
  await expect(verify(ana, ana, at("08:01"))).rejects.toThrow("No puedes verificar tu propia asistencia.");
  await setAccountActive(admin, ana, false, at("08:02"));
  expect(await getScanned(ana, luis, at("08:03"))).toBeNull();
  await expect(verify(luis, ana, at("08:03"))).rejects.toThrow("Esa cuenta no está activa o le faltan datos.");
  await expect(verify(luis, "nadie", at("08:03"))).rejects.toThrow("Esa cuenta no está activa o le faltan datos.");
  expect(await db.select().from(verifications)).toHaveLength(0);
});

test("cada quien ve las verificaciones que hizo en los últimos 30 días", async () => {
  const { ana, luis, eva } = await setup();
  await send(ana, "in", at("08:00"));
  await verify(luis, ana, at("08:05"));
  await send(ana, "out", at("12:00"));
  await verify(luis, ana, at("12:01"));
  await verify(eva, ana, at("12:02"));
  const seen = async (who: string, now: Date) =>
    (await listVerified(who, now)).map(({ name, areaName, kind, at }) => [name, areaName, kind, at.toISOString()]);
  const exit = ["Ana Quispe", "Sistemas", "out", at("12:01").toISOString()];
  const arrival = ["Ana Quispe", "Sistemas", "in", at("08:05").toISOString()];
  expect(await seen(luis, at("13:00"))).toEqual([exit, arrival]);
  expect(await seen(eva, at("13:00"))).toHaveLength(1);
  expect(await seen(ana, at("13:00"))).toEqual([]);
  // A los 30 días exactos todavía sale la más reciente.
  expect(await seen(luis, at("12:00", "2027-02-04"))).toEqual([exit]);
  expect(await seen(luis, at("12:00", "2027-02-05"))).toEqual([]);
});
