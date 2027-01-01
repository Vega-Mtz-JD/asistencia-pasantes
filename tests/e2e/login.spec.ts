import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll, resetDb, seedAccount, signIn } from "./helpers";

test.beforeEach(resetDb);

for (const viewport of [{ width: 1280, height: 800 }, { width: 375, height: 812 }])
  test(`ingreso a ${viewport.width} px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const ana = await seedAccount("intern", "Ana");

    await signIn(page, { ...ana, password: "no-es-la-clave" });
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Correo o contraseña incorrectos.");
    await expect(page.getByLabel("Correo")).toHaveValue(ana.email);
    await expectNoSidewaysScroll(page);

    await signIn(page, ana);
    await expect(page).toHaveURL("/inicio");
  });

test("avisa cuando hay demasiados intentos", async ({ page }) => {
  await page.route("**/api/auth/sign-in/email", (route) => route.fulfill({ status: 429, json: {} }));
  await signIn(page, { email: "ana@ejemplo.test", password: "cualquiera" });
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Demasiados intentos. Espera un minuto y vuelve a probar.",
  );
});

test("avisa cuando no hay conexión", async ({ page }) => {
  await page.route("**/api/auth/sign-in/email", (route) => route.abort());
  await signIn(page, { email: "ana@ejemplo.test", password: "cualquiera" });
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "No se pudo conectar. Revisa tu internet y vuelve a probar.",
  );
});

test("si el código no carga, la contraseña no termina en la dirección", async ({ page }) => {
  await page.route("**/*.js*", (route) => route.abort());
  await page.goto("/ingresar");
  await page.getByLabel("Correo").fill("ana@ejemplo.test");
  await page.getByLabel("Contraseña").fill("MI-CLAVE");
  await page.getByLabel("Contraseña").press("Enter");
  await page.getByRole("button").click({ force: true });
  await page.waitForTimeout(500);
  expect(page.url()).not.toContain("MI-CLAVE");
});

test("un problema de configuración no culpa a la contraseña", async ({ page }) => {
  await page.route("**/api/auth/sign-in/email", (route) =>
    route.fulfill({ status: 403, json: { code: "INVALID_ORIGIN" } }),
  );
  await signIn(page, { email: "ana@ejemplo.test", password: "cualquiera" });
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Algo falló de nuestro lado. Vuelve a probar en un momento.",
  );
});
