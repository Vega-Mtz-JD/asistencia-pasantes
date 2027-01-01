import { beforeEach, expect, test } from "vitest";
import { mark } from "@/server/attendance";
import { removeHoliday, saveArea, saveHoliday, saveIntern, setAssignments } from "@/server/organization";
import { getTodayPanel } from "@/server/today";
import { setAccountActive } from "@/server/accounts";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

/** Lunes 4 de enero. */
const at = (time: string, day = 4) => new Date(`2027-01-${String(day).padStart(2, "0")}T${time}:00-04:00`);

test("quién llegó, quién se fue, a quién se espera y a quién hoy no le toca", async () => {
  const admin = (await makeUser("admin")).id;
  const viewer = (await makeUser("viewer")).id;
  const areaId = await saveArea(admin, { name: "Sistemas", floor: "2" });
  const ids: Record<string, string> = {};
  for (const [name, weekdays, endDate] of [
    ["Ana", [1]], ["Beto", [1]], ["Ciro", [1]], ["Dora", [2]], ["Elsa", [1], "2027-01-03"], ["Fito", [2]],
  ] as [string, number[], string?][]) {
    ids[name] = (await makeUser("intern", { name, createdAt: at("07:00") })).id;
    await saveIntern(admin, {
      userId: ids[name], areaId, career: "x", startDate: "2027-01-01", endDate, toleranceMinutes: 15,
      schedule: weekdays.map((weekday) => ({ weekday, startTime: "08:00", endTime: "12:00" })),
    }, at("07:00"));
  }
  const press = (name: string, kind: "in" | "out", now: Date) =>
    mark(ids[name], { kind, requestId: crypto.randomUUID(), position: null, ip: null, deviceId: name }, now);
  await press("Ana", "in", at("08:02"));
  await press("Beto", "in", at("08:00"));
  await press("Beto", "out", at("11:30"));
  await press("Fito", "in", at("09:00"));
  const states = async (id: string, now = at("11:45")) =>
    (await getTodayPanel(id, now)).map(({ name, state, at }) => [name, state, at]);
  const everyone = [
    ["Ana", "in", "08:02"], ["Beto", "out", "11:30"], ["Ciro", "waiting", null],
    ["Dora", "off", null], ["Elsa", "off", null], ["Fito", "in", "09:00"],
  ];
  expect(await states(admin)).toEqual(everyone);
  await press("Beto", "in", at("14:03"));
  expect((await states(admin, at("14:10")))[1]).toEqual(["Beto", "in", "08:00"]);
  await press("Beto", "out", at("18:00"));
  expect((await states(admin, at("18:10")))[1]).toEqual(["Beto", "out", "18:00"]);
  expect((await states(admin, at("09:00", 11))).map(([, state]) => state))
    .toEqual(["waiting", "waiting", "waiting", "off", "off", "off"]);

  await saveHoliday(admin, { date: "2027-01-04", name: "Feriado" });
  expect((await states(admin))[2]).toEqual(["Ciro", "off", null]);
  await removeHoliday(admin, "2027-01-04");

  expect(await states(viewer)).toEqual([]);
  await setAssignments(admin, viewer, { internIds: [ids.Ana], areaIds: [] });
  expect(await states(viewer)).toEqual([everyone[0]]);
  await setAccountActive(admin, ids.Ana, false, at("11:50"));
  expect(await states(viewer)).toEqual([]);
});
