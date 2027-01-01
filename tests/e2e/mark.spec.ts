import { expect, test, type Page } from "@playwright/test";
import { eq, sql } from "drizzle-orm";
import { holidays, marks, schedules, user } from "@/db/schema";
import { laPazDate } from "@/lib/time";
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
  await expect(page.getByRole("region", { name: "Hoy" }).getByRole("listitem")).toHaveText(/Llegada.*\d\d:\d\d.*en oficina/);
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
  await expect(page.getByRole("button", { name: "Buscando tu ubicación…" })).toBeFocused();
  await expect(page.getByRole("status")).toHaveText("Buscando tu ubicación…");
  await page.getByRole("button", { name: "Marcar sin ubicación" }).click();
  await expect(page.getByRole("status")).toHaveText(/sin ubicación\.$/);
  await expect(leave(page)).toBeFocused();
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

/** El servidor guarda la marca, pero el celular no se entera. */
async function loseReply(page: Page) {
  await page.route("**/api/marcas", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    await route.abort();
  });
  await arrive(page).click();
  await expect(alert(page)).toHaveText(/^No pudimos confirmar/);
  await page.unroute("**/api/marcas");
}
const comeBack = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

test("tras perder la respuesta, volver a la página confirma la marca sin tocar", async ({ page }) => {
  await enter(page, await seedIntern("Ana"));
  await loseReply(page);
  await comeBack(page);
  await expect(page.getByRole("status")).toHaveText(/^Llegada registrada a las \d\d:\d\d\.$/);
  await expect(alert(page)).toHaveCount(0);
  await expect(leave(page)).toBeVisible();
  expect(await rows()).toHaveLength(1);
});

test("una llegada nueva no se confunde con la que quedó sin confirmar", async ({ page }) => {
  await enter(page, await seedIntern("Ana"));
  await loseReply(page);
  await age();
  const sent = await page.request.post("/api/marcas", {
    data: { kind: "out", requestId: crypto.randomUUID(), position: null },
  });
  expect((await sent.json()).result.ok).toBe(true);
  await db.update(marks).set({ markedAt: sql`${marks.markedAt} - interval '2 minutes'` });
  await comeBack(page);
  await expect(alert(page)).toHaveCount(0);
  await expect(arrive(page)).toBeVisible();
  await arrive(page).click();
  await expect(leave(page)).toBeVisible();
  expect(await rows()).toHaveLength(3);
});

test("se puede marcar aunque la página no tenga HTTPS", async ({ page }) => {
  // Sin conexión segura, el navegador no ofrece randomUUID.
  await page.addInitScript(() => Reflect.deleteProperty(Crypto.prototype, "randomUUID"));
  await enter(page, await seedIntern("Ana"));
  await arrive(page).click();
  await expect(page.getByRole("status")).toHaveText(/^Llegada registrada/);
});

test("una actualización pedida mientras se marca no deshace la marca", async ({ page }) => {
  await enter(page, await seedIntern("Ana"));
  await expect(arrive(page)).toBeEnabled();
  await page.waitForLoadState("networkidle");
  let old = "";
  await page.route("**/api/marcas", async (route) => {
    if (route.request().method() === "GET") {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return route.fulfill({ contentType: "application/json", body: old });
    }
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.fulfill({ response });
  });
  old = await (await page.request.get("/api/marcas")).text();
  const late = page.waitForResponse((response) => response.request().method() === "GET" && response.url().endsWith("/api/marcas"));
  await arrive(page).click();
  await page.waitForTimeout(150);
  await comeBack(page);
  await late;
  await page.waitForTimeout(300);
  await expect(leave(page)).toBeVisible();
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
  await expect(page.getByText(/^\d+ min de 4 h$/)).toBeVisible();
});

for (const unread of [false, true])
  test(`en un celular chico «Llegué» se ve entero${unread ? ", aun con el aviso" : ""}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await seedOffice();
    const ana = await seedIntern("Ana");
    if (unread) await db.update(user).set({ noticeSeenAt: null }).where(eq(user.id, ana.userId));
    await enter(page, ana);
    const box = (await arrive(page).boundingBox())!;
    const bar = (await page.getByRole("navigation", { name: "Principal" }).boundingBox())!;
    expect(box.y).toBeGreaterThan(0);
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    await expectNoSidewaysScroll(page);
  });

test("la barra de la jornada aparece solo cuando el servidor responde", async ({ page }) => {
  await enter(page, await seedIntern("Ana"));
  const worked = page.getByText(/ de 4 h$/);
  await expect(worked).toHaveCount(0);
  await page.route("**/api/marcas", (route) => route.request().method() === "POST" ? route.abort() : route.continue());
  await arrive(page).click();
  await expect(alert(page)).toHaveText(/^No pudimos confirmar/);
  await expect(worked).toHaveCount(0);
  await expect(page.getByText(/^Llegada registrada/)).toHaveCount(0);
  await page.unroute("**/api/marcas");
  await arrive(page).click();
  await expect(worked).toBeVisible();
  await expect(page.getByText(/^Llegaste a las \d\d:\d\d$/)).toBeVisible();
  await expect(page.getByRole("main").locator("header")).not.toContainText(/atras|tarde|falta/i);
});

test("sin horario hoy, o en feriado, se marca igual y no hay barra", async ({ page }) => {
  const ana = await seedIntern("Ana");
  await db.insert(holidays).values({ date: laPazDate(new Date()), name: "Aniversario" });
  await enter(page, ana);
  await arrive(page).click();
  await expect(page.getByText(/^Hoy llevas \d+ min$/)).toBeVisible();
  await db.delete(holidays);
  await db.delete(schedules);
  await page.reload();
  await expect(leave(page)).toBeVisible();
  await expect(page.getByText(/^Hoy llevas \d+ min$/)).toBeVisible();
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
