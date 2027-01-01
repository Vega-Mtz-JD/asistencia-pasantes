import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { assignments, workdays } from "@/db/schema";
import type { Role } from "@/lib/roles";
import { formatDay } from "@/lib/time";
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
