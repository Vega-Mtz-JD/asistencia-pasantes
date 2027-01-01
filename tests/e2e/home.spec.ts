import { expect, test, type Page } from "@playwright/test";
import { assignments, marks, workdays } from "@/db/schema";
import { formatDay, laPazDate } from "@/lib/time";
import type { Role } from "@/lib/roles";
import {
  db, enter, expectNoSidewaysScroll, onlySeededDays, pastMonth, resetDb, seedAccount, seedDay, seedIntern,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await resetDb();
  await page.setViewportSize({ width: 375, height: 812 });
});

const date = (day: number) => `${pastMonth}-${String(day).padStart(2, "0")}`;
const main = (page: Page) => page.getByRole("main");
const section = (page: Page, name: string) => main(page).getByRole("region", { name, exact: true });

const person = (page: Page, name: string) => section(page, "Hoy").getByRole("listitem").filter({ hasText: name });

/** Ana marcó hoy y llegó tarde el 5; Luis no marcó hoy y no tiene nada pendiente. */
async function setup(role: Role) {
  const [ana, luis] = [await seedIntern("Ana"), await seedIntern("Luis")];
  for (const { userId } of [ana, luis]) await onlySeededDays(userId);
  await seedDay(ana.userId, date(5), ["08:20", "12:00"]);
  const [today] = await db.insert(workdays).values({ internId: ana.userId, date: laPazDate(new Date()) }).returning();
  await db.insert(marks).values({ workdayId: today.id, kind: "in", markedAt: new Date(), requestId: crypto.randomUUID() });
  const viewer = await seedAccount(role, "Eva");
  if (role !== "admin")
    await db.insert(assignments).values([ana, luis].map(({ userId }) => ({ assigneeId: viewer.userId, internId: userId })));
  return { ana, luis, viewer };
}

test("supervisor: hoy, qué mirar, y al aceptar el aviso se va", async ({ page }) => {
  const { ana, viewer } = await setup("supervisor");
  await enter(page, viewer);
  await expect(person(page, "Ana")).toContainText(/llegó \d\d:\d\d/);
  await expect(person(page, "Luis")).toContainText("todavía no marcó");
  const alerts = section(page, "Para mirar");
  await expect(alerts).toContainText(`Llegó después de su horario el ${formatDay(date(5))}.`);
  await expect(alerts.getByRole("link")).toHaveCount(1);
  await expect(page.getByRole("banner")).toContainText(/1 de 2\s*están ahora/);
  await expect(page.getByRole("banner")).toContainText(/1\s*día por revisar/);
  await expect(page.getByRole("banner")).toContainText(/0 h\s*aceptadas/);
  await expect(page.getByRole("link", { name: "Revisar días" })).toHaveAttribute("href", "/revision");
  await expectNoSidewaysScroll(page);

  await alerts.getByRole("link", { name: "Ana" }).click();
  await expect(page).toHaveURL(`/revision/${ana.userId}`);
  await main(page).getByRole("button", { name: "Aceptar todo" }).click();
  await main(page).getByRole("button", { name: "Sí, aceptar" }).click();
  await expect(main(page).getByText("1 día aceptado.")).toBeVisible();
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Inicio" }).click();
  await expect(section(page, "Para mirar")).toContainText("Nada pendiente de mirar.");
});

test("administrador: ve a todos, entra al informe de esos días y conserva sus secciones", async ({ page }) => {
  const { ana, viewer } = await setup("admin");
  await enter(page, viewer);
  await expect(section(page, "Equipo").getByRole("link")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Revisar días" })).toHaveCount(0);
  await section(page, "Para mirar").getByRole("link", { name: "Ana" }).click();
  await expect(page).toHaveURL(new RegExp(`/informes/${ana.userId}\\?desde=${date(5)}`));
  await expect(main(page).getByRole("heading", { name: formatDay(date(5)) })).toBeVisible();
});

test("observador: ve hoy y los informes, sin avisos", async ({ page }) => {
  const { viewer } = await setup("viewer");
  await enter(page, viewer);
  await expect(section(page, "Equipo").getByRole("link")).toHaveCount(2);
  await expect(page.getByRole("banner")).toContainText("1 de 2");
  await expect(section(page, "Para mirar")).toHaveCount(0);
  await expect(main(page)).not.toContainText("Llegó después");
});

test("con muchos avisos muestra cinco personas y deja ver el resto", async ({ page }) => {
  for (const name of ["Ana", "Beto", "Ciro", "Dora", "Elsa", "Fito", "Gala"]) {
    const { userId } = await seedIntern(name);
    await onlySeededDays(userId);
    await seedDay(userId, date(5), ["08:20", "12:00"]);
  }
  await enter(page, await seedAccount("admin", "Zoe"));
  const alerts = section(page, "Para mirar");
  await expect(alerts.getByRole("link").filter({ visible: true })).toHaveCount(5);
  await alerts.getByText("Ver 2 más").click();
  await expect(alerts.getByRole("link").filter({ visible: true })).toHaveCount(7);
});
