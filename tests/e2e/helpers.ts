import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { areas, interns, marks, office, schedules, user, workdays } from "@/db/schema";
import { addDays, laPazDate } from "@/lib/time";
import type { Role } from "@/lib/roles";
import type { Proposed } from "@/lib/correction";
import { createAccount } from "@/server/accounts";
import { requestCorrection } from "@/server/corrections";
import { getOwnDay } from "@/server/review";
import { resetDb } from "../integration/helpers";

export { db, resetDb };

/** Crea una cuenta. Con `ready`, como si ya hubiera cambiado su clave temporal y leído el aviso. */
export async function seedAccount(role: Role, name: string, { ready = true } = {}) {
  const email = `${name.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "")}@ejemplo.test`;
  const { userId, temporaryPassword } = await createAccount(null, { name, email, role });
  if (ready) await db.update(user).set({ mustChangePassword: false, noticeSeenAt: new Date() }).where(eq(user.id, userId));
  return { userId, email, password: temporaryPassword };
}

export async function signIn(page: Page, { email, password }: { email: string; password: string }) {
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

export async function expectNoSidewaysScroll(page: Page) {
  const [content, screen] = await page.evaluate(() => [
    document.documentElement.scrollWidth, window.innerWidth,
  ]);
  expect(content, page.url()).toBeLessThanOrEqual(screen);
}

/** Ingresa y espera a estar dentro, para poder cambiar de página enseguida. */
export async function enter(page: Page, credentials: { email: string; password: string }) {
  await signIn(page, credentials);
  await expect(page).toHaveURL("/inicio");
}

/** Pasante con área y horario, listo para marcar. */
export async function seedIntern(name: string) {
  const account = await seedAccount("intern", name);
  const [area] = await db.insert(areas).values({ name: `Área de ${name}`, floor: "2" }).returning();
  await db.insert(interns).values({
    userId: account.userId, areaId: area.id, career: "Sistemas", startDate: "2026-01-01",
  });
  await db.insert(schedules).values(
    [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
      internId: account.userId, weekday, startTime: "08:00", endTime: "12:00",
    })),
  );
  return account;
}

export const OFFICE = { latitude: -16.5, longitude: -68.13 };
export const seedOffice = () => db.insert(office).values({ ...OFFICE, radiusMeters: 100, networks: [] });

/** El mes pasado completo, AAAA-MM: hoy puede ser día 1. */
export const pastMonth = addDays(`${laPazDate(new Date()).slice(0, 7)}-01`, -1).slice(0, 7);

/** Un día pasado con marcas que alternan llegada y salida. */
export async function seedDay(
  internId: string, date: string, times: string[], patch: Partial<typeof workdays.$inferInsert> = {},
) {
  const [day] = await db.insert(workdays).values({
    internId, date, schedule: { toleranceMinutes: 15, blocks: [{ startTime: "08:00", endTime: "12:00" }] }, ...patch,
  }).returning();
  if (times.length)
    await db.insert(marks).values(times.map((time, i) => ({
      workdayId: day.id, kind: i % 2 ? ("out" as const) : ("in" as const),
      markedAt: new Date(`${date}T${time}:00-04:00`), deviceId: "prueba", requestId: crypto.randomUUID(),
    })));
  return day;
}

/** Deja al pasante con solo los días que siembre la prueba. */
export async function onlySeededDays(internId: string) {
  await db.update(user).set({ createdAt: new Date("2025-01-01") }).where(eq(user.id, internId));
  await db.update(interns)
    .set({ startDate: "2025-01-01", syncedThrough: addDays(laPazDate(new Date()), -1) })
    .where(eq(interns.userId, internId));
}

/** Pide una corrección como lo hace la pantalla, con la versión del día que mostraba. */
export async function askCorrection(internId: string, date: string, proposed: Proposed, reason: string) {
  const version = (await getOwnDay(internId, date))?.day?.version ?? null;
  await requestCorrection(internId, date, { proposed, reason, description: "Soporte", version });
}
