import { beforeEach, describe, expect, test } from "vitest";
import { db } from "@/db";
import { marks, user, workdays } from "@/db/schema";
import type { MarkKind } from "@/lib/workday";
import { getMonth, getToday, mark, setDescription } from "@/server/attendance";
import { saveOffice } from "@/server/office";
import { saveArea, saveHoliday, saveIntern } from "@/server/organization";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

/** Un momento de La Paz. El 2027-01-05 es martes. */
const at = (time: string, date = "2027-01-05") => new Date(`${date}T${time}-04:00`);

let admin: Awaited<ReturnType<typeof makeUser>>;
async function makeIntern(patch: { endDate?: string; createdAt?: Date } = {}) {
  admin = await makeUser("admin");
  const ana = await makeUser("intern", { createdAt: patch.createdAt ?? at("08:00:00", "2026-12-01") });
  const areaId = await saveArea(admin.id, { name: `Área ${ana.id}`, floor: "2" });
  await saveIntern(admin.id, {
    userId: ana.id, areaId, career: "Sistemas", startDate: "2027-01-04", endDate: patch.endDate,
    toleranceMinutes: 15,
    schedule: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, startTime: "08:00", endTime: "12:00" })),
  }, at("08:00:00", "2026-12-01"));
  return ana.id;
}

const send = (
  internId: string,
  kind: MarkKind,
  now: Date,
  patch: Partial<Parameters<typeof mark>[1]> = {},
) =>
  mark(internId, {
    kind, requestId: crypto.randomUUID(), position: null, ip: null, deviceId: "celular", ...patch,
  }, now);

describe("marcar", () => {
  test("el botón alterna entre llegada y salida", async () => {
    const ana = await makeIntern();
    expect(await getToday(ana, at("08:00:00"))).toEqual({ next: "in", marks: [], description: null });
    const arrival = await send(ana, "in", at("08:02:10"));
    expect(arrival).toEqual({ kind: "in", at: at("08:02:10"), location: null, officeNetwork: null, requestId: expect.any(String), verifiedBy: [] });
    expect(await getToday(ana, at("08:03:00"))).toMatchObject({ next: "out", marks: [arrival] });
    await send(ana, "out", at("12:00:00"));
    expect((await getToday(ana, at("12:00:01")))?.next).toBe("in");
    await send(ana, "in", at("14:00:00"));
    expect(await db.select().from(workdays)).toHaveLength(1);
  });

  test("reenviar la misma marca devuelve la original", async () => {
    const ana = await makeIntern();
    const requestId = crypto.randomUUID();
    const first = await send(ana, "in", at("08:02:00"), { requestId });
    expect(await send(ana, "in", at("08:07:00"), { requestId })).toEqual(first);
    const twice = crypto.randomUUID();
    const [a, b] = await Promise.all([
      send(ana, "out", at("12:00:00"), { requestId: twice }),
      send(ana, "out", at("12:00:01"), { requestId: twice }),
    ]);
    expect(a).toEqual(b);
    expect(await db.select().from(marks)).toHaveLength(2);
  });

  test("cinco llegadas a la vez dejan una", async () => {
    const ana = await makeIntern();
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => send(ana, "in", at("08:00:00"))));
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await db.select().from(marks)).toHaveLength(1);
  });

  test("el identificador de otro pasante no muestra ni cambia su marca", async () => {
    const [ana, juan] = [await makeIntern(), await makeIntern()];
    const requestId = crypto.randomUUID();
    await send(ana, "in", at("08:02:00"), { requestId });
    await expect(send(juan, "in", at("09:00:00"), { requestId })).rejects.toThrow("Recarga la página e intenta de nuevo.");
    expect((await getToday(juan, at("09:01:00")))?.marks).toEqual([]);
    expect(await db.select().from(marks)).toHaveLength(1);
  });

  test("explica por qué no corresponde la marca", async () => {
    const ana = await makeIntern();
    await expect(send(ana, "out", at("08:00:00"))).rejects.toThrow("Hoy todavía no marcaste tu llegada.");
    await send(ana, "in", at("08:02:00"));
    await expect(send(ana, "in", at("09:00:00"))).rejects.toThrow("Ya marcaste tu llegada a las 08:02.");
    await expect(send(ana, "out", at("08:02:59"))).rejects.toThrow("Acabas de marcar tu llegada. Espera un minuto para marcar la salida.");
    await send(ana, "out", at("08:03:00"));
    await expect(send(ana, "out", at("09:00:00"))).rejects.toThrow("Ya marcaste tu salida a las 08:03.");
    await expect(send(ana, "in", at("08:03:30"))).rejects.toThrow("Acabas de marcar tu salida. Espera un minuto para marcar la llegada.");
  });

  test("el día es el de La Paz, aunque en UTC ya sea otro", async () => {
    const ana = await makeIntern();
    await send(ana, "in", new Date("2027-01-06T03:59:00Z"));
    expect((await getToday(ana, new Date("2027-01-06T04:00:00Z")))?.next).toBe("in");
    await send(ana, "in", new Date("2027-01-06T04:00:00Z"));
    expect((await db.select().from(workdays)).map((day) => day.date).sort()).toEqual(["2027-01-05", "2027-01-06"]);
  });

  test("sin datos de pasante explica qué hacer", async () => {
    const nueva = await makeUser("intern");
    expect(await getToday(nueva.id)).toBeNull();
    await expect(send(nueva.id, "in", at("08:00:00"))).rejects.toThrow("Faltan datos en tu cuenta. Pide al administrador que los complete.");
  });

  test("feriado, domingo y después del fin se aceptan", async () => {
    const ana = await makeIntern({ endDate: "2027-01-31" });
    await saveHoliday(admin.id, { date: "2027-01-22", name: "Estado Plurinacional" });
    for (const date of ["2027-01-22", "2027-01-24", "2027-02-10"]) await send(ana, "in", at("08:00:00", date));
    expect(await db.select().from(marks)).toHaveLength(3);
  });

  test("rechaza un tipo o identificador que la pantalla nunca envía", async () => {
    const ana = await makeIntern();
    const wrong = "Recarga la página e intenta de nuevo.";
    await expect(send(ana, "otro" as MarkKind, at("08:00:00"))).rejects.toThrow(wrong);
    await expect(send(ana, "in", at("08:00:00"), { requestId: "1" })).rejects.toThrow(wrong);
  });
});

describe("ubicación", () => {
  const near = { latitude: -16.50001, longitude: -68.13001, accuracy: 20 };
  const withOffice = async () => {
    const ana = await makeIntern();
    await saveOffice(admin.id, { coordinates: "-16.5, -68.13", radiusMeters: 100, networks: ["200.87.1.2"] });
    return ana;
  };

  test("guarda resultado, distancia, red y celular, pero no las coordenadas", async () => {
    const ana = await withOffice();
    const view = await send(ana, "in", at("08:00:00"), { position: near, ip: "200.87.1.2" });
    expect(view).toMatchObject({ location: "office", officeNetwork: true });
    const [row] = await db.select().from(marks);
    expect(row).toMatchObject({ location: "office", distanceMeters: 0, accuracyMeters: 20, deviceId: "celular" });
    expect(JSON.stringify([row, await db.select().from(workdays)])).not.toMatch(/16\.5|68\.13/);
  });

  test("sin oficina no opina sobre la ubicación", async () => {
    const ana = await makeIntern();
    await send(ana, "in", at("08:00:00"), { position: near, ip: "200.87.1.2" });
    expect((await db.select().from(marks))[0]).toMatchObject({
      location: null, distanceMeters: null, accuracyMeters: null, officeNetwork: null,
    });
  });

  test("una posición que no sirve no impide marcar", async () => {
    const ana = await withOffice();
    const bad = [null, "x", { latitude: "x" }, { ...near, latitude: NaN }, { ...near, accuracy: -1 }, { ...near, latitude: 91 }];
    for (const [i, position] of bad.entries()) {
      const view = await send(ana, i % 2 ? "out" : "in", at(`0${i + 1}:00:00`), { position });
      expect(view.location).toBe("none");
    }
  });
});

describe("descripción", () => {
  test("se guarda, se corrige y se borra", async () => {
    const ana = await makeIntern();
    const [now, today] = [at("12:00:00"), "2027-01-05"];
    await expect(setDescription(ana, "Hice algo", today, now)).rejects.toThrow("Marca tu llegada antes de escribir.");
    await send(ana, "in", at("08:00:00"));
    await setDescription(ana, "  Ordené el archivo  ", today, now);
    expect((await getToday(ana, now))?.description).toBe("Ordené el archivo");
    await expect(setDescription(ana, "x".repeat(501), today, now)).rejects.toThrow("Usa como máximo 500 caracteres.");
    // El formulario envía cada salto de línea como dos caracteres; la persona ve uno.
    await setDescription(ana, `${"x".repeat(498)}\r\ny`, today, now);
    expect((await getToday(ana, now))?.description).toBe(`${"x".repeat(498)}\ny`);
    await expect(setDescription(ana, "Tarde", today, at("00:01:00", "2027-01-06"))).rejects.toThrow("Ya es otro día. Recarga la página.");
    await setDescription(ana, " ", today, now);
    expect((await getToday(ana, now))?.description).toBeNull();
  });
});

describe("historial", () => {
  test("solo muestra lo propio y suma los tramos completos", async () => {
    const [ana, juan] = [await makeIntern(), await makeIntern()];
    await send(ana, "in", at("08:02:00"));
    await send(ana, "out", at("12:05:00"));
    await send(ana, "in", at("14:00:00"));
    await send(juan, "in", at("09:00:00", "2027-01-06"));
    const month = await getMonth(ana, "2027-01", at("10:00:00", "2027-01-07"));
    expect(month?.minutes).toBe(243);
    expect(month?.days.map((day) => [day.date, day.status])).toEqual([
      ["2027-01-06", "no-record"], ["2027-01-05", "missing-exit"], ["2027-01-04", "no-record"],
    ]);
  });

  test("no muestra vacíos de antes de que existiera la cuenta", async () => {
    // Las 23:00 del 5 en La Paz ya son el 6 en UTC.
    const ana = await makeIntern({ createdAt: at("23:00:00", "2027-01-05") });
    const month = await getMonth(ana, "2027-01", at("10:00:00", "2027-01-07"));
    expect(month?.days.map((day) => day.date)).toEqual(["2027-01-06", "2027-01-05"]);
  });

  test("sin datos de pasante no hay historial", async () => {
    const [nueva] = await db.insert(user).values({ name: "N", email: "n@ejemplo.test", role: "intern" }).returning();
    expect(await getMonth(nueva.id, "2027-01")).toBeNull();
  });
});
