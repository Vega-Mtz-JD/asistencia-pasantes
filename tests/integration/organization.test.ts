import { beforeEach, describe, expect, test } from "vitest";
import { db } from "@/db";
import { assignments, auditLogs, interns, schedules } from "@/db/schema";
import {
  getAssignments, getIntern, listAreas, listHolidays, removeHoliday, saveArea, saveHoliday,
  saveIntern, setAssignments,
} from "@/server/organization";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

const schedule = [{ weekday: 1, startTime: "08:00", endTime: "12:00" }];
const actions = async () => (await db.select().from(auditLogs)).map((log) => log.action);

async function setup() {
  const admin = await makeUser("admin");
  const ana = await makeUser("intern");
  const areaId = await saveArea(admin.id, { name: "Sistemas", floor: "2" });
  const input = {
    userId: ana.id, areaId, career: "Ingeniería de Sistemas",
    startDate: "2027-01-04", toleranceMinutes: 15, schedule,
  };
  return { admin, ana, areaId, input };
}

describe("áreas", () => {
  test("crea y corrige un área", async () => {
    const { admin, areaId } = await setup();
    await saveArea(admin.id, { id: areaId, name: " Sistemas y redes ", floor: "3" });
    expect(await listAreas()).toEqual([{ id: areaId, name: "Sistemas y redes", floor: "3" }]);
    expect(await actions()).toEqual(["area.create", "area.update"]);
  });

  test("rechaza nombres repetidos, aunque cambien las mayúsculas, y vacíos", async () => {
    const { admin } = await setup();
    await expect(saveArea(admin.id, { name: "SISTEMAS", floor: "1" })).rejects.toThrow(
      "Ya existe un área con ese nombre.",
    );
    await expect(saveArea(admin.id, { name: " ", floor: "1" })).rejects.toThrow("Escribe el nombre del área.");
  });
});

describe("pasantes", () => {
  test("guardar dos veces reemplaza el horario, no lo duplica", async () => {
    const { admin, ana, input } = await setup();
    await saveIntern(admin.id, input);
    await saveIntern(admin.id, {
      ...input, endDate: "2027-06-30", schedule: [{ weekday: 2, startTime: "14:00", endTime: "18:00" }],
    });
    expect(await getIntern(ana.id)).toEqual({
      ...input, endDate: "2027-06-30", schedule: [{ weekday: 2, startTime: "14:00", endTime: "18:00" }],
    });
    expect(await db.select().from(schedules)).toHaveLength(1);
    expect(await actions()).toEqual(["area.create", "intern.save", "intern.save"]);
  });

  test("rechaza una cuenta que no es de pasante", async () => {
    const { admin, input } = await setup();
    await expect(saveIntern(admin.id, { ...input, userId: admin.id })).rejects.toThrow(
      "Esa cuenta no es de un pasante.",
    );
  });

  test.each([
    [{ endDate: "2027-01-03" }, "La fecha final debe ser después del inicio."],
    [{ startDate: "2027-02-30" }, "Escribe una fecha de inicio válida."],
    [{ toleranceMinutes: -1 }, "La tolerancia va de 0 a 120 minutos."],
    [{ toleranceMinutes: 121 }, "La tolerancia va de 0 a 120 minutos."],
    [{ toleranceMinutes: NaN }, "La tolerancia va de 0 a 120 minutos."],
    [{ career: " " }, "Escribe la carrera."],
    [{ areaId: "ninguna" }, "Elige un área."],
    [{ schedule: [] }, "Agrega al menos un día."],
  ])("rechaza %o", async (change, message) => {
    const { admin, input } = await setup();
    await expect(saveIntern(admin.id, { ...input, ...change })).rejects.toThrow(message);
    expect(await db.select().from(interns)).toHaveLength(0);
  });
});

describe("feriados", () => {
  test("agrega, corrige el nombre y quita", async () => {
    const { admin } = await setup();
    await saveHoliday(admin.id, { date: "2027-01-22", name: "Estado Plurinacional" });
    await saveHoliday(admin.id, { date: "2027-01-22", name: "Día del Estado Plurinacional" });
    expect(await listHolidays()).toEqual([{ date: "2027-01-22", name: "Día del Estado Plurinacional" }]);
    await removeHoliday(admin.id, "2027-01-22");
    expect(await listHolidays()).toEqual([]);
    expect(await actions()).toEqual(["area.create", "holiday.save", "holiday.save", "holiday.remove"]);
    const renamed = (await db.select().from(auditLogs))[2];
    expect(renamed.before).toEqual({ date: "2027-01-22", name: "Estado Plurinacional" });
  });

  test("rechaza una fecha que no existe o un nombre vacío", async () => {
    const { admin } = await setup();
    await expect(saveHoliday(admin.id, { date: "2027-02-30", name: "X" })).rejects.toThrow("Escribe una fecha válida.");
    await expect(saveHoliday(admin.id, { date: "2027-02-01", name: "" })).rejects.toThrow("Escribe el nombre del feriado.");
  });
});

describe("asignaciones", () => {
  test("reemplaza las anteriores e ignora repetidos", async () => {
    const { admin, ana, areaId, input } = await setup();
    await saveIntern(admin.id, input);
    const boss = await makeUser("supervisor");
    await setAssignments(admin.id, boss.id, { internIds: [ana.id, ana.id], areaIds: [areaId] });
    expect(await getAssignments(boss.id)).toEqual({ internIds: [ana.id], areaIds: [areaId] });
    await setAssignments(admin.id, boss.id, { internIds: [], areaIds: [areaId] });
    expect(await getAssignments(boss.id)).toEqual({ internIds: [], areaIds: [areaId] });
    expect((await actions()).slice(-2)).toEqual(["assignment.set", "assignment.set"]);
  });

  test.each(["admin", "staff", "intern"] as const)("no acepta el rol %s", async (role) => {
    const { admin, areaId } = await setup();
    const person = await makeUser(role);
    await expect(
      setAssignments(admin.id, person.id, { internIds: [], areaIds: [areaId] }),
    ).rejects.toThrow("Solo se asignan pasantes a supervisores y observadores.");
    expect(await db.select().from(assignments)).toHaveLength(0);
  });

  test("rechaza un pasante o área que no existe", async () => {
    const { admin } = await setup();
    const boss = await makeUser("viewer");
    await expect(
      setAssignments(admin.id, boss.id, { internIds: ["nadie"], areaIds: [] }),
    ).rejects.toThrow("Un pasante o área ya no existe. Recarga la página.");
  });
});
