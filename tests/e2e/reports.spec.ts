import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { assignments, interns } from "@/db/schema";
import { eq } from "drizzle-orm";
import { monthName } from "@/lib/month";
import { formatDay } from "@/lib/time";
import type { Role } from "@/lib/roles";
import {
  db, enter, expectNoSidewaysScroll, onlySeededDays, pastMonth, resetDb, seedAccount, seedDay, seedIntern,
} from "./helpers";

test.beforeEach(resetDb);

const date = (day: number) => `${pastMonth}-${String(day).padStart(2, "0")}`;
const whole = `desde=${date(1)}&hasta=${date(28)}`;
const main = (page: Page) => page.getByRole("main");
const phone = { width: 375, height: 812 };

/** Ana con una semana revisada a medias y Luis con un día. El que mira tiene asignada a Ana. */
async function setup(role: Role = "supervisor") {
  const ana = await seedIntern("Ana");
  const luis = await seedIntern("Luis");
  await onlySeededDays(ana.userId);
  await onlySeededDays(luis.userId);
  await seedDay(ana.userId, date(4), ["08:02", "12:05"], { status: "accepted", description: "Ordené el archivo" });
  await seedDay(ana.userId, date(5), ["08:20", "12:00"], { status: "accepted" });
  await seedDay(ana.userId, date(6), [], { status: "absent" });
  await seedDay(ana.userId, date(7), [], { status: "justified" });
  await seedDay(ana.userId, date(8), ["08:15", "12:00"]);
  await seedDay(luis.userId, date(4), ["08:00", "12:00"]);
  const viewer = await seedAccount(role, "Eva");
  if (role !== "admin") await db.insert(assignments).values({ assigneeId: viewer.userId, internId: ana.userId });
  return { ana, luis, viewer };
}

async function expectWeek(page: Page) {
  for (const [label, value] of [
    ["Medios días", "2"], ["Días completos", "0"], ["Total de horas", "8 horas"],
    ["Asistió", "3"], ["No vino", "1"], ["Justificado", "1"], ["Sin registro", "0"], ["Atrasos", "1 (20 min)"],
    ["Horas aceptadas", "7 h 43 min"], ["Horas por revisar", "3 h 45 min"], ["Horas totales", "11 h 28 min"], ["Diferencia", "−4 h 17 min"],
  ])
    await expect(main(page).locator("dl:visible > div").filter({ has: page.getByText(label, { exact: true }) }).first())
      .toHaveText(`${label}${value}`);
}

test("supervisor en el celular: menú, mes, totales y detalle", async ({ page }) => {
  await page.setViewportSize(phone);
  const { ana, viewer } = await setup();
  await enter(page, viewer);
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Informes" }).click();
  await main(page).getByRole("link", { name: monthName(pastMonth) }).click();
  await expect(page).toHaveURL(new RegExp(`desde=${date(1)}`));
  await expect(main(page).getByRole("link", { name: "Luis" })).toHaveCount(0);
  await expectWeek(page);
  await expect(main(page)).toContainText(`Revisado hasta el ${formatDay(date(7))}`);
  await expectNoSidewaysScroll(page);

  await main(page).getByRole("link", { name: "Ana" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ana" })).toBeVisible();
  await expect(main(page)).toContainText(`Revisado hasta el ${formatDay(date(7))}`);
  await expectWeek(page);
  const five = main(page).getByRole("listitem").filter({ hasText: formatDay(date(5)) });
  await expect(five).toContainText("08:20 a 12:00");
  await expect(five).toContainText("Llegó 20 min después de su hora");
  await expect(main(page).getByText("Ordené el archivo")).toBeVisible();
  await expectNoSidewaysScroll(page);
  await main(page).getByRole("link", { name: "Revisar" }).click();
  await expect(page).toHaveURL(`/revision/${ana.userId}`);
});

test("administrador en la computadora: tabla de todos y filtros que se conservan", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const { ana, luis, viewer } = await setup("admin");
  await enter(page, viewer);
  await page.goto(`/informes?${whole}`);
  const table = main(page).getByRole("table");
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table.getByRole("row", { name: /^Ana/ })).toContainText("7 h 43 min");
  await main(page).getByLabel("Pasante").selectOption(luis.userId);
  await main(page).getByRole("button", { name: "Ver informe" }).click();
  await expect(page).toHaveURL(new RegExp(`pasante=${luis.userId}`));
  await expect(table.getByRole("row")).toHaveCount(2);
  await page.reload();
  await expect(main(page).getByLabel("Pasante")).toHaveValue(luis.userId);
  await expect(table.getByRole("row")).toHaveCount(2);

  const [{ areaId }] = await db.select().from(interns).where(eq(interns.userId, ana.userId));
  await main(page).getByLabel("Pasante").selectOption("");
  await main(page).getByLabel("Área").selectOption(areaId);
  await main(page).getByRole("button", { name: "Ver informe" }).click();
  await expect(table.getByRole("row", { name: /^Ana/ })).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(2);
  await main(page).getByRole("link", { name: monthName(pastMonth) }).click();
  await expect(main(page).getByLabel("Área")).toHaveValue(areaId);
  await expectNoSidewaysScroll(page);

  await table.getByRole("link", { name: "Ana" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ana" })).toBeVisible();
  await expect(main(page).getByRole("link", { name: "Revisar" })).toHaveCount(0);
});

test("observador: mira sin poder decidir, y solo a sus asignados", async ({ page }) => {
  await page.setViewportSize(phone);
  const { ana, luis, viewer } = await setup("viewer");
  await enter(page, viewer);
  await page.goto(`/informes/${ana.userId}?${whole}`);
  await expectWeek(page);
  await expect(main(page).getByRole("button", { name: /Aceptar|Pedir corrección|Reabrir|No vino/ })).toHaveCount(0);
  await expect(main(page).getByRole("link", { name: "Revisar" })).toHaveCount(0);
  await page.goto(`/informes/${luis.userId}?${whole}`);
  await expect(page.getByText("No encontramos esa página")).toBeVisible();
  await page.goto(`/informes?pasante=${luis.userId}&${whole}`);
  await expect(main(page).getByText("Sin datos en estas fechas.")).toBeVisible();
  await page.goto(`/informes?pasante=%00&area=a&area=b&${whole}`);
  await expect(main(page).getByRole("button", { name: "Ver informe" })).toBeVisible();
});

test("fechas que no sirven: explica y conserva el filtro", async ({ page }) => {
  await page.setViewportSize(phone);
  const { ana, viewer } = await setup();
  await enter(page, viewer);
  for (const [query, message] of [
    [`desde=${date(10)}&hasta=${date(5)}`, "La fecha inicial debe ser anterior a la final."],
    ["desde=2026-02-30&hasta=", "Revisa las fechas."],
    ["desde=2010-01-01&hasta=2026-01-01", "Elige como máximo un año."],
  ]) {
    await page.goto(`/informes?${query}&pasante=${ana.userId}`);
    await expect(main(page).getByRole("alert")).toHaveText(message);
    await expect(main(page).getByLabel("Pasante")).toHaveValue(ana.userId);
  }
});

test("sin asignaciones explica qué hacer; otros roles no entran", async ({ page }) => {
  await enter(page, await seedAccount("viewer", "Oto"));
  await page.goto("/informes");
  await expect(main(page)).toContainText("Todavía no tienes pasantes asignados. Pide al administrador que te los asigne.");
  for (const role of ["staff", "intern"] as const) {
    await page.context().clearCookies();
    await enter(page, await seedAccount(role, role === "staff" ? "Luz" : "Beto"));
    await expect(page.getByRole("link", { name: "Informes" })).toHaveCount(0);
    await page.goto("/informes");
    await expect(page).toHaveURL("/sin-permiso");
    await page.goto("/informes/x");
    await expect(page).toHaveURL("/sin-permiso");
  }
});

test("descarga lo mismo que muestra, y nada ajeno", async ({ page, browser, baseURL }) => {
  const { ana, luis, viewer } = await setup("viewer");
  await enter(page, viewer);
  await page.goto(`/informes/${ana.userId}?${whole}`);
  for (const [name, extension, start] of [["Descargar PDF", "pdf", "%PDF"], ["Descargar Excel", "xlsx", "PK"]]) {
    const waiting = page.waitForEvent("download");
    await main(page).getByRole("link", { name }).click();
    const file = await waiting;
    expect(file.suggestedFilename()).toBe(`asistencia-${date(1)}-a-${date(28)}.${extension}`);
    expect(readFileSync(await file.path()).subarray(0, start.length).toString()).toBe(start);
  }
  const get = (query: string) => page.request.get(`/informes/descargar?${query}`, { maxRedirects: 0 });
  const good = await get(`formato=pdf&${whole}`);
  expect(good.status()).toBe(200);
  expect(good.headers()["cache-control"]).toBe("private, no-store");
  expect((await get(`formato=doc&${whole}`)).status()).toBe(400);
  expect((await get("formato=pdf&desde=2026-02-30&hasta=")).status()).toBe(400);
  for (const filter of [`pasante=${luis.userId}`, "pasante=nada", "pasante=%00", "area=nada"])
    expect((await get(`formato=xlsx&${whole}&${filter}`)).status()).toBe(404);

  await page.context().clearCookies();
  await enter(page, ana);
  expect((await get(`formato=pdf&${whole}`)).headers().location).toBe("/sin-permiso");
  const stranger = await browser.newContext({ baseURL });
  const denied = await stranger.request.get(`/informes/descargar?formato=pdf&${whole}`, { maxRedirects: 0 });
  expect(denied.headers().location).toMatch(/\/ingresar$/);
  await stranger.close();
});
