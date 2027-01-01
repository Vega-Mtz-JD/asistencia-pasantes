import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { rateLimit } from "@/db/schema";
import { consume } from "@/server/rate-limit";
import { resetDb } from "./helpers";

beforeEach(resetDb);

const rule = { window: 60, max: 30 };
const start = Date.UTC(2027, 0, 5, 12);

test("ingresos espaciados nunca se bloquean, por muchos que sean", async () => {
  for (let i = 0; i < 90; i++)
    expect((await consume("oficina", rule, start + i * 40_000)).allowed, `ingreso ${i + 1}`).toBe(true);
});

test("pasado el minuto se puede volver a intentar, aunque se haya insistido", async () => {
  for (let i = 0; i < 30; i++) await consume("oficina", rule, start + i * 1000);
  expect(await consume("oficina", rule, start + 45_000)).toEqual({ allowed: false, retryAfter: 15 });
  expect(await consume("oficina", rule, start + 60_000)).toEqual({ allowed: true, retryAfter: null });
});

test("40 intentos a la vez dejan pasar justo 30", async () => {
  const results = await Promise.all(Array.from({ length: 40 }, () => consume("oficina", rule, start)));
  expect(results.filter((result) => result.allowed)).toHaveLength(30);
});

test("limpia los contadores viejos", async () => {
  await consume("vieja", rule, start);
  await consume("nueva", rule, start + 2 * 3_600_000);
  expect((await db.select().from(rateLimit)).map((row) => row.key)).toEqual(["nueva"]);
});
