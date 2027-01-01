import { expect, test } from "@playwright/test";
import { enter, expectNoSidewaysScroll, resetDb, seedAccount, signIn } from "./helpers";

test.beforeEach(resetDb);

test("crear un pasante, que ingrese, cambie su clave y luego desactivarlo", async ({ page, browser }) => {
  await enter(page, await seedAccount("admin", "Jefa"));
  await page.getByRole("navigation").getByRole("link", { name: "Cuentas" }).click();
  await page.getByRole("link", { name: "Crear cuenta" }).click();
  await page.getByLabel("Nombre completo").fill("Ana Quispe");
  await page.getByLabel("Correo").fill("Ana@EJEMPLO.test");
  await page.getByLabel("Rol").selectOption("Pasante");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByText("Entrégala en persona. No volverá a mostrarse.")).toBeVisible();
  const password = await page.getByTestId("temporary-password").innerText();

  const other = await browser.newContext();
  const anaPage = await other.newPage();
  await signIn(anaPage, { email: "ana@ejemplo.test", password });
  await anaPage.getByLabel("Contraseña actual").fill(password);
  await anaPage.getByLabel("Contraseña nueva", { exact: true }).fill("una-clave-nueva");
  await anaPage.getByLabel("Repite la contraseña nueva").fill("una-clave-nueva");
  await anaPage.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(anaPage.getByRole("heading", { name: "Hola, Ana" })).toBeVisible();

  await page.getByRole("navigation").getByRole("link", { name: "Cuentas" }).click();
  await page.getByLabel("Buscar").fill("quispe");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await page.getByRole("link", { name: "Ana Quispe" }).click();
  await page.getByRole("button", { name: "Desactivar cuenta" }).click();
  await page.getByRole("button", { name: "Sí, desactivar" }).click();
  await expect(page.getByRole("button", { name: "Activar cuenta" })).toBeVisible();
  await anaPage.reload();
  await expect(anaPage).toHaveURL("/ingresar");
  await other.close();
});

test("avisa si el correo ya existe y conserva lo escrito", async ({ page }) => {
  await enter(page, await seedAccount("admin", "Jefa"));
  await page.goto("/admin/cuentas/nueva");
  await page.getByLabel("Nombre completo").fill("Otra Jefa");
  await page.getByLabel("Correo").fill("jefa@ejemplo.test");
  await page.getByLabel("Rol").selectOption("Administrador");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Ya existe una cuenta con ese correo.");
  await expect(page.getByLabel("Nombre completo")).toHaveValue("Otra Jefa");
  await expect(page.getByLabel("Rol")).toHaveValue("admin");
});

test("la lista se lee en celular", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await enter(page, await seedAccount("admin", "Jefa"));
  await seedAccount("supervisor", "Maximiliano Fernández de la Quintana Aramayo");
  await page.goto("/admin/cuentas");
  await expect(page.getByRole("link", { name: /Maximiliano/ })).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("corregir el correo de una cuenta", async ({ page, browser }) => {
  const ana = await seedAccount("intern", "Anna");
  await enter(page, await seedAccount("admin", "Jefa"));
  await page.goto(`/admin/cuentas/${ana.userId}`);
  await page.getByLabel("Nombre completo").fill("Ana Quispe");
  await page.getByLabel("Correo").fill("ana.quispe@ejemplo.test");
  await page.getByRole("button", { name: "Guardar cuenta" }).click();
  await expect(page.getByText("Cuenta guardada.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ana Quispe");

  const other = await browser.newContext();
  await enter(await other.newPage(), { email: "ana.quispe@ejemplo.test", password: ana.password });
  await other.close();
});

test("en la cuenta propia no se elige el rol", async ({ page }) => {
  const admin = await seedAccount("admin", "Jefa");
  await enter(page, admin);
  await page.goto(`/admin/cuentas/${admin.userId}`);
  await expect(page.getByLabel("Nombre completo")).toHaveValue("Jefa");
  await expect(page.getByLabel("Rol")).toHaveCount(0);
});
