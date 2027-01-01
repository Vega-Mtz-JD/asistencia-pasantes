import { expect, test } from "@playwright/test";
import { enter, expectNoSidewaysScroll, resetDb, seedAccount } from "./helpers";

test.beforeEach(resetDb);

test("el administrador guarda la oficina desde su celular", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: -16.5, longitude: -68.13, accuracy: 20 });
  await page.setViewportSize({ width: 375, height: 812 });
  await enter(page, await seedAccount("admin", "Jefa"));
  await page.getByRole("button", { name: "Más" }).click();
  await page.getByRole("region", { name: "Más opciones" }).getByRole("link", { name: "Oficina" }).click();
  await page.getByRole("button", { name: "Usar mi ubicación actual" }).click();
  await expect(page.getByLabel("Coordenadas")).toHaveValue("-16.5, -68.13");
  await page.getByLabel("Radio en metros").fill("120");
  await page.getByRole("button", { name: "Agregar esta conexión" }).click();
  await page.getByRole("button", { name: "Guardar oficina" }).click();
  await expect(page.getByText("Oficina guardada.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Coordenadas")).toHaveValue("-16.5, -68.13");
  await expect(page.getByLabel("Radio en metros")).toHaveValue("120");
  await expect(page.getByLabel("Redes de la oficina")).toHaveValue(/^(127\.0\.0\.1|::1)$/);
  await expectNoSidewaysScroll(page);
});

test("un supervisor no entra a la oficina", async ({ page }) => {
  await enter(page, await seedAccount("supervisor", "Luis"));
  await page.goto("/admin/oficina");
  await expect(page).toHaveURL("/sin-permiso");
});
