import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { auditLogs, office } from "@/db/schema";
import { getOffice, saveOffice } from "@/server/office";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

const input = { coordinates: "-16.5, -68.13", radiusMeters: 100, networks: ["200.87.1.2"] };

test("sin configurar no hay oficina", async () => {
  expect(await getOffice()).toBeNull();
});

test("guardar dos veces deja una oficina y dos registros", async () => {
  const admin = await makeUser("admin");
  await saveOffice(admin.id, input);
  await saveOffice(admin.id, { ...input, radiusMeters: 150, networks: [" 200.87.1.2", "200.87.1.2", ""] });
  expect(await db.select().from(office)).toHaveLength(1);
  expect(await getOffice()).toEqual({
    latitude: -16.5, longitude: -68.13, radiusMeters: 150, networks: ["200.87.1.2"],
  });
  const logs = await db.select().from(auditLogs);
  expect(logs.map((log) => log.action)).toEqual(["office.save", "office.save"]);
  expect(logs[1].before).toMatchObject({ radiusMeters: 100 });
});

test("rechaza datos que no sirven, con un mensaje claro", async () => {
  const admin = await makeUser("admin");
  const save = (patch: Partial<typeof input>) => saveOffice(admin.id, { ...input, ...patch });
  await expect(save({ coordinates: "La Paz" })).rejects.toThrow("Pega las coordenadas como aparecen en el mapa: -16.5, -68.13");
  for (const radiusMeters of [29, 1001, NaN, 50.5])
    await expect(save({ radiusMeters })).rejects.toThrow("El radio va de 30 a 1000 metros.");
  await expect(save({ networks: ["casa"] })).rejects.toThrow("Esa dirección de internet no es válida.");
  expect(await getOffice()).toBeNull();
});
