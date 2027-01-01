import { expect, test, type Page } from "@playwright/test";
import { marks } from "@/db/schema";
import { db, enter, expectNoSidewaysScroll, OFFICE, resetDb, seedAccount, seedIntern, seedOffice } from "./helpers";

test.beforeEach(async ({ page }) => {
  await resetDb();
  await page.setViewportSize({ width: 375, height: 812 });
});

const arrive = (page: Page) => page.getByRole("button", { name: "Llegué" });
const leave = (page: Page) => page.getByRole("button", { name: "Me voy" });
const alert = (page: Page) => page.getByRole("main").getByRole("alert");
const rows = () => db.select().from(marks);
/** Como si la última marca se hubiera hecho hace dos minutos. */
const age = () => db.update(marks).set({ markedAt: new Date(Date.now() - 120_000) });

test("marca la llegada en la oficina con un toque", async ({ page, context }) => {
  await seedOffice();
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ ...OFFICE, accuracy: 20 });
  await enter(page, await seedIntern("Ana"));
  await arrive(page).click();
  await expect(page.getByRole("status")).toHaveText(/^Llegada registrada a las \d\d:\d\d, en oficina\.$/);
  await expect(leave(page)).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveText(/Llegada.*\d\d:\d\d.*en oficina/);
  await expectNoSidewaysScroll(page);
  expect(await rows()).toMatchObject([{ kind: "in", location: "office", accuracyMeters: 20 }]);
  expect((await context.cookies()).find((cookie) => cookie.name === "dispositivo")).toMatchObject({
    httpOnly: true, sameSite: "Lax", value: (await rows())[0].deviceId,
  });
});

test("sin permiso de ubicación marca igual", async ({ page }) => {
  await seedOffice();
  await enter(page, await seedIntern("Ana"));
  await arrive(page).click();
  await expect(page.getByRole("status")).toHaveText(/^Llegada registrada a las \d\d:\d\d, sin ubicación\.$/);
});

test("si nadie responde al permiso, se puede marcar sin ubicación", async ({ page }) => {
  await seedOffice();
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = () => {};
  });
  await enter(page, await seedIntern("Ana"));
  await arrive(page).click();
  await expect(page.getByText("Buscando tu ubicación…")).toBeVisible();
  await page.getByRole("button", { name: "Marcar sin ubicación" }).click();
  await expect(page.getByRole("status")).toHaveText(/sin ubicación\.$/);
});

test("sin oficina configurada no pide ubicación", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = () => document.body.setAttribute("data-asked", "");
  });
  await enter(page, await seedIntern("Ana"));
  await arrive(page).click();
  await expect(page.getByRole("status")).toHaveText(/^Llegada registrada a las \d\d:\d\d\.$/);
  await expect(page.locator("[data-asked]")).toHaveCount(0);
  await expect(page.getByText("Tu ubicación se pide solo al marcar.")).toHaveCount(0);
});

test("un toque doble deja una sola marca", async ({ page }) => {
  await enter(page, await seedIntern("Ana"));
  await arrive(page).dblclick();
  await expect(page.getByRole("status")).toHaveText(/^Llegada registrada/);
  await expect(alert(page)).toHaveCount(0);
  expect(await rows()).toHaveLength(1);
});

test("si se pierde la respuesta, tocar de nuevo no duplica", async ({ page }) => {
  await enter(page, await seedIntern("Ana"));
  let lose = true;
  await page.route("**/api/marcas", async (route) => {
    if (!lose || route.request().method() !== "POST") return route.continue();
    await route.fetch(); // El servidor guarda la marca, pero el celular no se entera.
    await route.abort();
  });
  await arrive(page).click();
  await expect(alert(page)).toHaveText("No pudimos confirmar tu marca. Toca de nuevo: no se duplicará.");
  const [saved] = await rows();
  lose = false;
  await arrive(page).click();
  await expect(page.getByRole("status")).toHaveText(/^Llegada registrada/);
  await expect(alert(page)).toHaveCount(0);
  expect(await rows()).toEqual([saved]);
});

test("volver a la página sin internet no la rompe", async ({ page, context }) => {
  await enter(page, await seedIntern("Ana"));
  await expect(arrive(page)).toBeEnabled();
  await context.setOffline(true);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await arrive(page).click();
  await expect(alert(page)).toHaveText("No pudimos confirmar tu marca. Toca de nuevo: no se duplicará.");
  await context.setOffline(false);
  await arrive(page).click();
  await expect(page.getByRole("status")).toHaveText(/^Llegada registrada/);
});

test("si otra pestaña ya marcó, lo explica y se pone al día", async ({ page, context }) => {
  await enter(page, await seedIntern("Ana"));
  await expect(arrive(page)).toBeEnabled();
  const other = await context.newPage();
  await other.goto("/inicio");
  await arrive(other).click();
  await expect(leave(other)).toBeVisible();
  await arrive(page).click();
  await expect(alert(page)).toHaveText(/^Ya marcaste tu llegada a las \d\d:\d\d\.$/);
  await expect(leave(page)).toBeVisible();
  expect(await rows()).toHaveLength(1);
});

test("una actualización lenta no deshace la marca en pantalla", async ({ page }) => {
  await enter(page, await seedIntern("Ana"));
  await expect(arrive(page)).toBeEnabled();
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/marcas", async (route) => {
    if (route.request().method() === "POST") return route.continue();
    const response = await route.fetch();
    await held;
    await route.fulfill({ response });
  });
  const asked = page.waitForRequest((request) => request.url().endsWith("/api/marcas") && request.method() === "GET");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await asked;
  await page.waitForTimeout(300);
  await arrive(page).click();
  await expect(leave(page)).toBeVisible();
  await page.waitForTimeout(800);
  const late = page.waitForResponse((response) => response.request().method() === "GET" && response.url().endsWith("/api/marcas"));
  release();
  await late;
  await page.waitForTimeout(300);
  await expect(leave(page)).toBeVisible();
});

test("marca la salida y después cuenta qué hizo", async ({ page }) => {
  await enter(page, await seedIntern("Ana"));
  await arrive(page).click();
  await expect(leave(page)).toBeVisible();
  await expect(page.getByLabel(/Qué hiciste hoy/)).toHaveCount(0);
  await age();
  await page.reload();
  await leave(page).click();
  await expect(page.getByRole("status").first()).toHaveText(/^Salida registrada/);
  await page.getByLabel(/Qué hiciste hoy/).fill("Ordené el archivo");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Guardado.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(/Qué hiciste hoy/)).toHaveValue("Ordené el archivo");
  await expect(page.getByText(/^Hoy llevas \d+ min\.$/)).toBeVisible();
});

test("un pasante sin datos sabe qué hacer", async ({ page }) => {
  await enter(page, await seedAccount("intern", "Ana"));
  await expect(page.getByText("Faltan datos en tu cuenta. Pide al administrador que los complete.")).toBeVisible();
  await expect(arrive(page)).toHaveCount(0);
});

test("si la sesión se cerró, marcar lleva a ingresar", async ({ page, context }) => {
  await enter(page, await seedIntern("Ana"));
  await expect(arrive(page)).toBeEnabled();
  await context.clearCookies();
  await arrive(page).click();
  await expect(page).toHaveURL("/ingresar");
  expect(await rows()).toEqual([]);
});

for (const role of ["admin", "supervisor", "staff", "viewer"] as const)
  test(`${role} no marca asistencia`, async ({ page }) => {
    await enter(page, await seedAccount(role, "Luis"));
    await expect(arrive(page)).toHaveCount(0);
    const response = await page.request.post("/api/marcas", {
      data: { kind: "in", requestId: crypto.randomUUID(), position: null },
    });
    expect(response.status()).toBe(401);
  });

test("la ruta rechaza lo que no es JSON y lo mal escrito", async ({ page }) => {
  await enter(page, await seedIntern("Ana"));
  const post = (data: string, type: string) =>
    page.request.post("/api/marcas", { data, headers: { "content-type": type } });
  const good = JSON.stringify({ kind: "in", requestId: crypto.randomUUID(), position: null });
  expect((await post(good, "text/plain")).status()).toBe(415);
  expect((await post("{", "application/json")).status()).toBe(400);
  expect((await post("null", "application/json")).status()).toBe(400);
  expect(await rows()).toEqual([]);
});
