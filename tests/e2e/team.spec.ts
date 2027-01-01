import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { areas, assignments, interns, marks, schedules, user, workdays } from "@/db/schema";
import type { Role } from "@/lib/roles";
import { formatDay, laPazDate } from "@/lib/time";
import { db, enter, expectNoSidewaysScroll, onlySeededDays, pastMonth, resetDb, seedAccount, seedDay, seedIntern } from "./helpers";

test.beforeEach(async ({ page }) => {
  await resetDb();
  await page.setViewportSize({ width: 320, height: 800 });
});

const date = (day: number) => `${pastMonth}-${String(day).padStart(2, "0")}`;
const main = (page: Page) => page.getByRole("main");
const cell = (page: Page, day: number) => main(page).getByRole("button", { name: new RegExp(`^${formatDay(date(day))}`) });

async function setup(role: Role) {
  const ana = await seedIntern("Ana");
  await seedIntern("Luis");
  await onlySeededDays(ana.userId);
  await seedDay(ana.userId, date(4), ["08:00", "12:00"], { description: "Ordené el archivo" });
  await seedDay(ana.userId, date(5), ["08:00", "12:00"]);
  await db.update(workdays).set({ status: "accepted", halfDays: 1 }).where(eq(workdays.date, date(4)));
  const viewer = await seedAccount(role, "Eva");
  if (role !== "admin") await db.insert(assignments).values({ assigneeId: viewer.userId, internId: ana.userId });
  return { ana, viewer };
}

test("supervisor: del equipo al calendario de un pasante y de ahí a revisar", async ({ page }) => {
  const { ana, viewer } = await setup("supervisor");
  await enter(page, viewer);
  await expect(main(page).getByText("Asistencia de esta semana")).toBeVisible();
  await expect(main(page).getByText("Horas por área este mes")).toHaveCount(0);
  await expectNoSidewaysScroll(page);
  await main(page).getByRole("link", { name: "Ver calendario de Ana" }).click();
  await expect(page).toHaveURL(`/equipo/${ana.userId}`);
  await main(page).getByRole("link", { name: "Mes anterior" }).click();
  await cell(page, 4).click();
  await expect(main(page)).toContainText("Ordené el archivo");
  await expect(main(page).getByRole("link", { name: "Revisar" })).toHaveCount(0);
  await expect(main(page).getByRole("button", { name: "Agregar nota" })).toHaveCount(0);
  await expectNoSidewaysScroll(page);
  await cell(page, 5).click();
  await main(page).getByRole("link", { name: "Revisar" }).click();
  await expect(page).toHaveURL(`/revision/${ana.userId}`);
});

test("observador: mira lo mismo, sin decidir", async ({ page }) => {
  const { ana, viewer } = await setup("viewer");
  await enter(page, viewer);
  await main(page).getByRole("link", { name: "Ver calendario de Ana" }).click();
  await page.goto(`/equipo/${ana.userId}?mes=${pastMonth}&dia=${date(5)}`);
  await expect(main(page)).toContainText("Sumará medio día si se acepta.");
  await expect(main(page).getByRole("link", { name: "Revisar" })).toHaveCount(0);
});

test("administrador: todos y horas por área; otros roles no entran", async ({ page, browser, baseURL }) => {
  const { ana, viewer } = await setup("admin");
  await enter(page, viewer);
  await expect(main(page).getByRole("link", { name: /^Ver calendario de/ })).toHaveCount(2);
  await expect(main(page).getByText("Horas por área este mes")).toBeVisible();
  const other = await browser.newPage({ baseURL });
  await enter(other, await seedAccount("staff", "Luz"));
  await other.goto(`/equipo/${ana.userId}`);
  await expect(other).toHaveURL("/sin-permiso");
  await other.close();
});

test("la tabla del mes se lee por filas", async ({ page }) => {
  const { ana, viewer } = await setup("supervisor");
  const today = laPazDate(new Date());
  const [day] = await db.insert(workdays).values({ internId: ana.userId, date: today, status: "accepted", halfDays: 2 }).returning();
  await db.insert(marks).values({ workdayId: day.id, kind: "in", markedAt: new Date(), requestId: crypto.randomUUID() });
  await page.setViewportSize({ width: 1280, height: 900 });
  await enter(page, viewer);
  const table = main(page).getByRole("table", { name: /^Días de cada pasante en / });
  const row = table.getByRole("row").filter({ has: page.getByRole("rowheader", { name: /Ana/ }) });
  await expect(row.getByRole("rowheader")).toContainText("Área de Ana");
  await expect(row.getByRole("cell", { name: "Aceptado" })).toHaveCount(1);
  await expect(row).toContainText("8 h");
  await expect(table.getByRole("columnheader", { name: formatDay(today) })).toHaveCount(1);
  await expect(page.getByRole("banner")).toContainText(/8 h\s*aceptadas/);
});

test("sin pasantes explica qué hacer", async ({ page }) => {
  await enter(page, await seedAccount("admin", "Zoe"));
  await expect(main(page).getByRole("link", { name: /^Cuentas/ })).toBeVisible();
  await expect(main(page).getByRole("table")).toHaveCount(0);
  await expectNoSidewaysScroll(page);
});

test("con 40 pasantes la página no se desplaza a los lados ni se hace interminable", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const viewer = await seedAccount("admin", "Zoe");
  const [area] = await db.insert(areas).values({ name: "Unidad de Tecnologías de Información y Comunicación", floor: "2" }).returning();
  const people = Array.from({ length: 40 }, (_, i) => ({
    id: crypto.randomUUID(), name: `Maximiliano Fernando Villavicencio Quisbert ${String(i).padStart(2, "0")}`,
    email: `p${i}@ejemplo.test`, role: "intern" as const,
  }));
  await db.insert(user).values(people);
  await db.insert(interns).values(people.map(({ id }) => ({ userId: id, areaId: area.id, career: "x", startDate: laPazDate(new Date()) })));
  await db.insert(schedules).values(people.flatMap(({ id }) => [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    internId: id, weekday, startTime: "08:00", endTime: "12:00",
  }))));
  await enter(page, viewer);
  await expectNoSidewaysScroll(page);
  const links = main(page).getByRole("link", { name: /^Ver calendario de/ });
  await expect(links).toHaveCount(12);
  await main(page).getByRole("button", { name: "Ver los 40 pasantes" }).click();
  await expect(links).toHaveCount(40);
  await expectNoSidewaysScroll(page);
  for (const width of [768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoSidewaysScroll(page);
  }
});

test("con todos los días del mes y nombres largos, la página no se mueve hacia los costados", async ({ page }) => {
  await seedIntern("Maximiliana Fernandez Villavicencio");
  await enter(page, await seedAccount("admin", "Eva"));
  const days = await main(page).getByRole("table").evaluate((table: HTMLTableElement) => {
    // Un mes usado de lunes a domingo, sin depender de qué día corre la prueba.
    for (const row of table.rows) while (row.cells.length < 34) row.cells[4].after(row.cells[4].cloneNode(true));
    for (const cell of table.querySelectorAll("thead th [aria-hidden]")) cell.textContent = "28";
    return table.rows[0].cells.length;
  });
  expect(days).toBe(34);
  for (const width of [768, 1024, 1100, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expectNoSidewaysScroll(page);
  }
});

test("con el celular de costado, Más muestra todo lo suyo", async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await enter(page, await seedAccount("admin", "Eva"));
  await page.getByRole("button", { name: "Más" }).click();
  const menu = page.getByRole("region", { name: "Más opciones" });
  expect((await menu.boundingBox())!.y).toBeGreaterThanOrEqual(0);
  await menu.getByRole("link", { name: "Créditos de las fotos" }).scrollIntoViewIfNeeded();
  await menu.getByRole("link", { name: "Áreas" }).click();
  await expect(page).toHaveURL("/admin/areas");
});
