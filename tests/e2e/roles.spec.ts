import { expect, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { user } from "@/db/schema";
import { ROLE_LABELS, ROLES } from "@/lib/roles";
import { db, expectNoSidewaysScroll, resetDb, seedAccount, signIn } from "./helpers";

test.beforeEach(resetDb);

test("sin sesión, toda ruta lleva a ingresar", async ({ page }) => {
  for (const path of ["/", "/inicio", "/cambiar-clave", "/admin/cuentas"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/ingresar");
  }
});

test("una cookie falsa no da acceso", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "better-auth.session_token", value: "falsa.falsa", url: baseURL! }]);
  await page.goto("/inicio");
  await expect(page).toHaveURL("/ingresar");
});

for (const role of ROLES)
  test(`${ROLE_LABELS[role]}: ve su inicio y puede salir`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await signIn(page, await seedAccount(role, "Ana"));
    await expect(page.getByRole("heading", { name: "Hola, Ana" })).toBeVisible();
    await expect(page.getByText(ROLE_LABELS[role], { exact: true })).toBeVisible();
    await expectNoSidewaysScroll(page);
    // El encabezado recorta lo que sobra: que nada quede fuera de la pantalla.
    for (const item of await page.getByRole("banner").locator("a, button").all())
      await expect(item).toBeInViewport({ ratio: 1 });

    await page.goto("/admin/cuentas");
    const denied = page.getByText("No tienes permiso para ver esta página.");
    if (role === "admin") await expect(denied).toBeHidden();
    else await expect(denied).toBeVisible();

    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL("/ingresar");
    await page.goto("/inicio");
    await expect(page).toHaveURL("/ingresar");
  });

test("una cuenta desactivada con sesión abierta pierde el acceso", async ({ page }) => {
  const ana = await seedAccount("intern", "Ana");
  await signIn(page, ana);
  await expect(page).toHaveURL("/inicio");
  await db.update(user).set({ active: false }).where(eq(user.id, ana.userId));
  await page.reload();
  await expect(page).toHaveURL("/ingresar");
});

test("con clave temporal hay que cambiarla antes de seguir", async ({ page }) => {
  const ana = await seedAccount("intern", "Ana", { ready: false });
  await signIn(page, ana);
  await expect(page).toHaveURL("/cambiar-clave");
  await page.goto("/inicio");
  await expect(page).toHaveURL("/cambiar-clave");

  const change = async (current: string, next: string, repeat = next) => {
    await page.getByLabel("Contraseña actual").fill(current);
    await page.getByLabel("Contraseña nueva", { exact: true }).fill(next);
    await page.getByLabel("Repite la contraseña nueva").fill(repeat);
    await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  };
  const alert = page.getByRole("main").getByRole("alert");
  await change(ana.password, "corta");
  await expect(alert).toHaveText("Usa al menos 10 caracteres.");
  await change(ana.password, ana.password);
  await expect(alert).toHaveText("La contraseña nueva debe ser distinta de la actual.");
  await change(ana.password, "una-clave-nueva", "otra-clave-nueva");
  await expect(alert).toHaveText("Las contraseñas nuevas no coinciden.");
  await change("no-es-la-actual", "una-clave-nueva");
  await expect(alert).toHaveText("La contraseña actual no es correcta.");
  await change(ana.password, "una-clave-nueva");
  await expect(page).toHaveURL("/inicio");

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await signIn(page, { ...ana, password: "una-clave-nueva" });
  await expect(page).toHaveURL("/inicio");
});
