import { expect, test, type Page } from "@playwright/test";
import { enter, resetDb, seedAccount } from "./helpers";

test.beforeEach(resetDb);

const UNSURE = "No pudimos confirmar si se guardó. Revisa tu internet, recarga la página y compruébalo.";
const alert = (page: Page) => page.getByRole("main").getByRole("alert");

test("sin conexión, el formulario conserva lo escrito", async ({ page, context }) => {
  await enter(page, await seedAccount("admin", "Jefa"));
  await page.goto("/admin/cuentas/nueva");
  await page.getByLabel("Nombre completo").fill("Ana Quispe");
  await page.getByLabel("Correo").fill("ana@ejemplo.test");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(alert(page)).toHaveText(UNSURE);
  await expect(page.getByLabel("Nombre completo")).toHaveValue("Ana Quispe");
  await context.setOffline(false);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByTestId("temporary-password")).toBeVisible();
});

test("sin conexión, desactivar y cambiar la contraseña también avisan", async ({ page, context }) => {
  const ana = await seedAccount("intern", "Ana");
  await enter(page, await seedAccount("admin", "Jefa"));
  await page.goto(`/admin/cuentas/${ana.userId}`);
  await page.getByRole("button", { name: "Desactivar cuenta" }).click();
  await context.setOffline(true);
  await page.getByRole("button", { name: "Sí, desactivar" }).click();
  await expect(alert(page)).toHaveText(UNSURE);
  await context.setOffline(false);

  await page.goto("/cambiar-clave");
  await page.getByLabel("Contraseña actual").fill("la-de-ahora");
  await page.getByLabel("Contraseña nueva", { exact: true }).fill("una-clave-nueva");
  await page.getByLabel("Repite la contraseña nueva").fill("una-clave-nueva");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(alert(page)).toHaveText(UNSURE);
});

test("si la sesión venció a mitad del formulario, lleva a ingresar", async ({ page, context }) => {
  await enter(page, await seedAccount("admin", "Jefa"));
  await page.goto("/admin/cuentas/nueva");
  await page.getByLabel("Nombre completo").fill("Ana Quispe");
  await page.getByLabel("Correo").fill("ana@ejemplo.test");
  await context.clearCookies();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL("/ingresar");
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeVisible();
});
