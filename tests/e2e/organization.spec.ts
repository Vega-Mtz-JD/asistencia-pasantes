import { expect, test } from "@playwright/test";
import { enter, expectNoSidewaysScroll, resetDb, seedAccount } from "./helpers";

test.beforeEach(resetDb);

test("área, horario del pasante y supervisor quedan guardados", async ({ page }) => {
  const ana = await seedAccount("intern", "Ana");
  const luis = await seedAccount("supervisor", "Luis");
  await enter(page, await seedAccount("admin", "Jefa"));

  await page.goto("/admin/areas");
  await page.getByLabel("Nombre").fill("Sistemas");
  await page.getByLabel("Piso").fill("2");
  await page.getByRole("button", { name: "Agregar área" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Sistemas" })).toBeVisible();

  await page.goto(`/admin/cuentas/${ana.userId}`);
  await page.getByLabel("Área").selectOption("Sistemas (piso 2)");
  await page.getByLabel("Carrera").fill("Ingeniería de Sistemas");
  await page.getByLabel("Inicio de la pasantía").fill("2027-01-04");
  await expect(page.getByLabel("Tolerancia en minutos")).toHaveValue("15");
  await expect(page.getByLabel("Entrada")).toHaveCount(5);
  await page.getByLabel("Salida").first().fill("07:00");
  await page.getByRole("button", { name: "Guardar datos" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("La salida debe ser después de la entrada.");
  await page.getByLabel("Salida").first().fill("13:00");
  await page.getByRole("button", { name: "Quitar" }).last().click();
  await page.getByRole("button", { name: "Guardar datos" }).click();
  await expect(page.getByText("Datos guardados.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Carrera")).toHaveValue("Ingeniería de Sistemas");
  await expect(page.getByLabel("Salida").first()).toHaveValue("13:00");
  await expect(page.getByLabel("Entrada")).toHaveCount(4);

  await page.goto(`/admin/cuentas/${luis.userId}`);
  await page.getByLabel("Ana").check();
  await page.getByLabel("Sistemas (piso 2)").check();
  await page.getByRole("button", { name: "Guardar asignaciones" }).click();
  await expect(page.getByText("Asignaciones guardadas.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Ana")).toBeChecked();
  await expect(page.getByLabel("Sistemas (piso 2)")).toBeChecked();
});

test("agregar y quitar un feriado", async ({ page }) => {
  await enter(page, await seedAccount("admin", "Jefa"));
  await page.goto("/admin/feriados");
  await page.getByLabel("Fecha").fill("2027-08-06");
  await page.getByLabel("Nombre").fill("Día de la Independencia");
  await page.getByRole("button", { name: "Agregar feriado" }).click();
  const row = page.getByRole("listitem").filter({ hasText: "Día de la Independencia" });
  await expect(row).toContainText("viernes, 6 de agosto de 2027");
  await row.getByRole("button", { name: "Quitar" }).click();
  await expect(row).toBeHidden();
});

test("el horario se edita en celular", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const ana = await seedAccount("intern", "Ana");
  await enter(page, await seedAccount("admin", "Jefa"));
  await page.goto("/admin/areas");
  await page.getByLabel("Nombre").fill("Sistemas");
  await page.getByLabel("Piso").fill("2");
  await page.getByRole("button", { name: "Agregar área" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Sistemas" })).toBeVisible();
  await page.goto(`/admin/cuentas/${ana.userId}`);
  await expect(page.getByLabel("Entrada").first()).toBeVisible();
  await expectNoSidewaysScroll(page);
});
