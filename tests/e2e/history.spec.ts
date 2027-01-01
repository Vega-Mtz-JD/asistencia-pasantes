import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { user } from "@/db/schema";
import { laPazDate } from "@/lib/time";
import { db, enter, expectNoSidewaysScroll, pastMonth, resetDb, seedAccount, seedDay, seedIntern } from "./helpers";

test.beforeEach(resetDb);

// Se usa el mes pasado completo: hoy puede ser día 1.
const past = pastMonth;
const nameOf = (value: string) =>
  new Intl.DateTimeFormat("es-BO", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}-01`));

test("el pasante ve sus días, sus horas y cambia de mes", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const ana = await seedIntern("Ana");
  await db.update(user).set({ createdAt: new Date("2025-01-01") }).where(eq(user.id, ana.userId));
  await seedDay(ana.userId, `${past}-10`, ["08:02", "12:05", "14:00", "16:00"], { description: "Ordené el archivo" });
  await seedDay(ana.userId, `${past}-11`, ["08:00"]);
  await enter(page, ana);
  await page.getByRole("link", { name: "Mi asistencia" }).click();
  await expect(page.getByRole("link", { name: "Mes siguiente" })).toHaveCount(0);
  await page.getByRole("link", { name: "Mes anterior" }).click();

  await expect(page).toHaveURL(`/asistencia?mes=${past}`);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(new RegExp(nameOf(past), "i"));
  await expect(page.getByText("0 h aceptadas y 8 h en revisión").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 3 }).first()).toContainText(/^(Semana del|Día)/);
  const day = (number: number) => page.getByRole("listitem").filter({ hasText: new RegExp(`\\b${number} de `) });
  await expect(day(10)).toContainText("08:02 a 12:05");
  await expect(day(10)).toContainText("14:00 a 16:00");
  await expect(day(10)).toContainText("En revisión");
  await expect(day(10)).toContainText("Sumará día completo");
  await expect(day(10)).toContainText("Ordené el archivo");
  await expect(day(11)).toContainText("Por corregir");
  await expect(day(12)).toContainText("Sin llenar");
  await expectNoSidewaysScroll(page);
  await page.getByRole("link", { name: "Mes siguiente" }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(new RegExp(nameOf(laPazDate(new Date()).slice(0, 7)), "i"));
});

test("un mes inválido o futuro muestra el actual, y vacío lo dice", async ({ page }) => {
  await enter(page, await seedIntern("Ana"));
  const current = nameOf(laPazDate(new Date()).slice(0, 7));
  for (const value of ["basura", "2099-01", "2027-13"]) {
    await page.goto(`/asistencia?mes=${value}`);
    await expect(page.getByText(`No hay registros en ${current}.`)).toBeVisible();
  }
});

test("solo los pasantes tienen historial, y sin datos se explica", async ({ page, browser }) => {
  await enter(page, await seedAccount("supervisor", "Luis"));
  await page.goto("/asistencia");
  await expect(page).toHaveURL("/sin-permiso");
  const other = await (await browser.newContext()).newPage();
  await enter(other, await seedAccount("intern", "Nueva"));
  await other.goto("/asistencia");
  await expect(other.getByText("Faltan datos en tu cuenta.")).toBeVisible();
  await other.context().close();
});
