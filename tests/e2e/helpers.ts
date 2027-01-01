import { expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { areas, interns, office, schedules, user } from "@/db/schema";
import type { Role } from "@/lib/roles";
import { createAccount } from "@/server/accounts";
import { resetDb } from "../integration/helpers";

export { db, resetDb };

/** Crea una cuenta. Con `ready`, como si ya hubiera cambiado su clave temporal. */
export async function seedAccount(role: Role, name: string, { ready = true } = {}) {
  const email = `${name.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "")}@ejemplo.test`;
  const { userId, temporaryPassword } = await createAccount(null, { name, email, role });
  if (ready) await db.update(user).set({ mustChangePassword: false }).where(eq(user.id, userId));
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
  expect(content).toBeLessThanOrEqual(screen);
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
