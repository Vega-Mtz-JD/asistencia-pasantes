import { beforeEach, expect, test } from "vitest";
import { describeAlert } from "@/lib/alert";
import { listAlerts } from "@/server/alerts";
import { mark } from "@/server/attendance";
import { decideCorrection, requestCorrection } from "@/server/corrections";
import { saveOffice } from "@/server/office";
import { saveArea, saveIntern, setAssignments } from "@/server/organization";
import { acceptAll, decide, getOwnDay, getReview } from "@/server/review";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

const on = (day: number, time: string) => new Date(`2027-01-${String(day).padStart(2, "0")}T${time}:00-04:00`);
const now = on(6, "10:00");
const FAR = { latitude: -16.6, longitude: -68.13, accuracy: 10 };

/** Ana y Luis, con horario de lunes a viernes. Eva supervisa a Ana. Es miércoles 6. */
async function setup() {
  const admin = (await makeUser("admin")).id;
  const eva = (await makeUser("supervisor", { name: "Eva" })).id;
  const areaId = await saveArea(admin, { name: "Sistemas", floor: "2" });
  const [ana, luis] = await Promise.all(["Ana", "Luis"].map(async (name) =>
    (await makeUser("intern", { name, createdAt: on(4, "07:00") })).id));
  for (const userId of [ana, luis])
    await saveIntern(admin, {
      userId, areaId, career: "x", startDate: "2027-01-04", toleranceMinutes: 15,
      schedule: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startTime: "08:00", endTime: "12:00" })),
    }, on(4, "07:00"));
  await setAssignments(admin, eva, { internIds: [ana], areaIds: [] });
  const work = async (internId: string, day: number, deviceId: string, position: unknown = null, start = "08:00") => {
    for (const [kind, time] of [["in", start], ["out", "12:00"]] as const)
      await mark(internId, { kind, requestId: crypto.randomUUID(), position, ip: null, deviceId }, on(day, time));
  };
  const alerts = async (viewer: string, at = now) => Object.fromEntries(
    (await listAlerts(viewer, at)).map(({ name, alerts }) => [name, alerts.map(describeAlert)]));
  return { admin, eva, ana, luis, work, alerts };
}
const shared = (who: string) => `Marcó con el mismo celular o computadora que ${who} el lunes 4 de enero. Puede ser prestado.`;

test("el mismo dispositivo el mismo día avisa en los dos, y sin nombrar a quien no le toca", async () => {
  const { admin, eva, ana, luis, work, alerts } = await setup();
  await work(ana, 4, "celular-1");
  await work(luis, 4, "celular-1");
  await work(ana, 5, "celular-1");
  await work(luis, 5, "celular-2");
  expect(await alerts(admin)).toEqual({ Ana: [shared("Luis")], Luis: [shared("Ana")] });
  expect(await alerts(eva)).toEqual({ Ana: [shared("otro pasante")] });
});

test("el mismo dispositivo en días distintos no avisa", async () => {
  const { admin, ana, luis, work, alerts } = await setup();
  await work(ana, 4, "celular-1");
  await work(luis, 5, "celular-1");
  expect(await alerts(admin)).toEqual({
    Ana: ["Sin registro el martes 5 de enero."], Luis: ["Sin registro el lunes 4 de enero."],
  });
});

test("dos marcas que vienen de correcciones no comparten dispositivo", async () => {
  const { admin, eva, ana, luis, alerts } = await setup();
  await setAssignments(admin, eva, { internIds: [ana, luis], areaIds: [] });
  for (const id of [ana, luis])
    for (const date of ["2027-01-04", "2027-01-05"]) {
      const version = (await getOwnDay(id, date, now))!.day!.version;
      await requestCorrection(id, date, { proposed: [{ start: "08:00", end: "12:00" }], reason: "x", version }, now);
      await decideCorrection(eva, (await getOwnDay(id, date, now))!.day!.correction!.id, { accept: true }, now);
    }
  expect(await alerts(admin)).toEqual({});
});

test("lejos y tarde; aceptar quita los avisos y reabrir los devuelve", async () => {
  const { admin, eva, ana, luis, work, alerts } = await setup();
  await saveOffice(admin, { coordinates: "-16.5, -68.13", radiusMeters: 100, networks: [] });
  await work(ana, 4, "a", FAR, "08:30");
  await work(ana, 5, "a");
  await work(luis, 4, "b");
  await work(luis, 5, "b");
  const expected = { Ana: ["Marcó lejos de la oficina el lunes 4 de enero.", "Llegó después de su horario el lunes 4 de enero."] };
  expect(await alerts(eva)).toEqual(expected);
  await acceptAll(eva, ana, (await getReview(eva, ana, undefined, now))!.days, now);
  expect(await alerts(eva)).toEqual({});
  const four = (await getReview(eva, ana, "2027-01", now))!.days.filter((day) => day.date === "2027-01-04");
  await decide(eva, ana, four, { decision: "reopen", comment: "x" }, now);
  expect(await alerts(eva)).toEqual(expected);
});

test("sin oficina configurada nadie está lejos; hoy no cuenta", async () => {
  const { admin, ana, luis, work, alerts } = await setup();
  for (const day of [4, 5]) { await work(ana, day, "a", FAR); await work(luis, day, "b", FAR); }
  await work(ana, 6, "a", FAR, "09:30");
  expect(await alerts(admin, on(6, "18:00"))).toEqual({});
});

test("observador, funcionario y pasante no reciben avisos", async () => {
  const { admin, ana, alerts } = await setup();
  const viewer = (await makeUser("viewer")).id;
  await setAssignments(admin, viewer, { internIds: [ana], areaIds: [] });
  for (const id of [viewer, ana, (await makeUser("staff")).id]) expect(await alerts(id)).toEqual({});
  expect(Object.keys(await alerts(admin))).toEqual(["Ana", "Luis"]);
});
