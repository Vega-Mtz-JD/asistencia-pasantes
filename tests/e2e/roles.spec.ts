import { expect, test, type Locator, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { user } from "@/db/schema";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/roles";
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

const phone = { width: 375, height: 812 };
const laptop = { width: 1280, height: 720 };
const nav = (page: Page) => page.getByRole("navigation", { name: "Principal" });
const DESTINATIONS: Record<Role, string[]> = {
  admin: ["Inicio", "Calendario", "Informes", "Cuentas", "Áreas", "Feriados", "Oficina"],
  supervisor: ["Inicio", "Revisión", "Calendario", "Informes"],
  staff: ["Inicio", "Calendario"],
  viewer: ["Inicio", "Calendario", "Informes"],
  intern: ["Inicio", "Mi QR", "Mi asistencia"],
};
const onScreen = (item: Locator) => expect(item).toBeInViewport({ ratio: 1 });

for (const role of ROLES)
  test(`${ROLE_LABELS[role]}: ve su inicio, sus secciones y puede salir`, async ({ page }) => {
    await page.setViewportSize(laptop);
    await signIn(page, await seedAccount(role, "Ana"));
    await expect(page.getByRole("heading", { name: "Hola, Ana" })).toBeVisible();
    await expect(page.getByText(ROLE_LABELS[role], { exact: true }).filter({ visible: true })).toHaveCount(1);
    await expect(nav(page).getByRole("link")).toHaveText(DESTINATIONS[role]);
    await expect(nav(page).getByRole("link", { name: "Inicio" })).toHaveAttribute("aria-current", "page");
    for (const item of [...await nav(page).getByRole("link").all(), page.getByRole("link", { name: "Contraseña", exact: true }), page.getByRole("button", { name: "Cerrar sesión" })])
      await onScreen(item);

    await page.setViewportSize(phone);
    await expectNoSidewaysScroll(page);
    const direct = DESTINATIONS[role].slice(0, 4);
    await expect(nav(page).getByRole("link")).toHaveText(direct);
    for (const item of await nav(page).getByRole("link").all()) await onScreen(item);
    const more = page.getByRole("button", { name: "Más" });
    await more.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("region", { name: "Más opciones" });
    for (const name of [...DESTINATIONS[role].slice(4), "Contraseña"]) await onScreen(menu.getByRole("link", { name }));
    await onScreen(menu.getByText(ROLE_LABELS[role], { exact: true }));
    await onScreen(menu.getByRole("button", { name: "Cerrar sesión" }));
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(more).toBeFocused();

    await page.goto("/admin/cuentas");
    const denied = page.getByText("No tienes permiso para ver esta página.");
    if (role === "admin") await expect(denied).toBeHidden();
    else await expect(denied).toBeVisible();

    await more.click();
    await menu.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL("/ingresar");
    await page.goto("/inicio");
    await expect(page).toHaveURL("/ingresar");
  });

test("en el celular, Más se cierra al elegir y nada tapa el final de la página", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await signIn(page, await seedAccount("admin", "Maximiliana Bustamante de la Fuente y Villarroel Santa Cruz"));
  await page.getByRole("button", { name: "Más" }).click();
  await expectNoSidewaysScroll(page);
  const menu = page.getByRole("region", { name: "Más opciones" });
  await menu.getByRole("link", { name: "Oficina" }).click();
  await expect(page.getByRole("heading", { name: "Oficina", level: 1 })).toBeVisible();
  await expect(menu).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const [last, bar] = await Promise.all([page.getByRole("main").boundingBox(), nav(page).boundingBox()]);
  expect(last!.y + last!.height).toBeLessThanOrEqual(bar!.y);
  await page.setViewportSize(laptop);
  await expectNoSidewaysScroll(page);
  await onScreen(page.getByRole("button", { name: "Cerrar sesión" }));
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
