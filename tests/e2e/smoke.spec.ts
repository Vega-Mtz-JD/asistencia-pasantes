import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { areas, assignments } from "@/db/schema";
import { db, enter, expectNoSidewaysScroll, onlySeededDays, pastMonth, resetDb, seedAccount, seedDay, seedIntern } from "./helpers";

test.beforeEach(() => resetDb());

test("la página abre en español", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});

/** Abre cada ruta en tres anchos, en claro y en oscuro. */
async function visitAll(page: Page, paths: string[]) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message}`));
  page.on("console", (message) => {
    // El navegador anota así cualquier respuesta 404, que aquí es la esperada.
    if (message.type() === "error" && !message.text().includes("status of 404")) errors.push(`${page.url()}: ${message.text()}`);
  });
  for (const path of paths)
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto(path);
      await expect(page.locator("h1"), path).toHaveCount(1);
      await expect(page.getByRole("main"), path).toHaveCount(1);
      for (const width of [320, 768, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await expectNoSidewaysScroll(page);
      }
    }
  expect(errors).toEqual([]);
}

const PUBLIC = ["/ingresar", "/que-se-guarda", "/creditos"];
test("todas las pantallas sin sesión", ({ page }) => visitAll(page, PUBLIC));

const date = `${pastMonth}-05`;
const ROUTES = {
  intern: () => ["/inicio", "/mi-qr", "/asistencia", `/asistencia/${date}`, "/cambiar-clave", "/sin-permiso", "/no-existe", "/creditos"],
  staff: () => ["/inicio", "/verificar", "/calendario"],
  viewer: (id: string) => ["/inicio", "/calendario", `/equipo/${id}`, "/informes", `/informes/${id}`],
  supervisor: (id: string) => ["/inicio", "/revision", `/revision/${id}`, `/revision/${id}?mes=${pastMonth}`, "/calendario", `/equipo/${id}`, "/informes", `/informes/${id}?desde=${date}&hasta=${date}`, "/verificar"],
  admin: (id: string) => ["/inicio", "/calendario", "/informes", "/admin/cuentas", "/admin/cuentas/nueva", `/admin/cuentas/${id}`, "/admin/areas", "/admin/feriados", "/admin/oficina"],
};
for (const role of ["intern", "staff", "viewer", "supervisor", "admin"] as const)
  test(`todas las pantallas de ${role}`, async ({ page }) => {
    const ana = await seedIntern("Maximiliana Fernandez Villavicencio");
    await onlySeededDays(ana.userId);
    await seedDay(ana.userId, date, ["08:00", "12:00"]);
    await db.insert(areas).values({ name: "Unidad de Tecnologías de Información y Comunicación", floor: "12" });
    const who = role === "intern" ? ana : await seedAccount(role, "Eva");
    if (role === "viewer" || role === "supervisor")
      await db.insert(assignments).values({ assigneeId: who.userId, internId: ana.userId });
    await enter(page, who);
    await visitAll(page, ROUTES[role](ana.userId));
  });

test("los créditos nombran la foto, su licencia y el uso de IA, sin iniciar sesión", async ({ page }) => {
  await page.goto("/ingresar");
  await page.getByRole("link", { name: "Créditos de las fotos" }).click();
  await expect(page).toHaveURL("/creditos");
  const main = page.getByRole("main");
  await expect(main).toContainText("EEJCC");
  await expect(main.getByRole("link", { name: "La Paz Skyline" })).toHaveAttribute("href", "https://commons.wikimedia.org/wiki/File:La_Paz_Skyline.jpg");
  await expect(main.getByRole("link", { name: "CC BY-SA 4.0" }).first()).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0/deed.es");
  await expect(main).toContainText("inteligencia artificial");
});

test("en modo oscuro el QR sigue negro sobre blanco y con su margen", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 375, height: 812 });
  await enter(page, await seedIntern("Ana"));
  await page.goto("/mi-qr");
  const code = page.getByRole("img", { name: "Código QR para verificar tu asistencia" });
  await expect(code).toBeVisible();
  const { data, info } = await sharp(await code.screenshot()).greyscale().raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => data[(y * info.width + x) * info.channels];
  // Cuatro módulos de margen de los 45 o más que tiene de lado.
  const margin = Math.floor(info.width * 0.05);
  for (let i = 0; i < info.width; i++)
    for (const [x, y] of [[i, margin], [i, info.height - 1 - margin], [margin, i], [info.width - 1 - margin, i]])
      if (x < info.width && y < info.height) expect(at(x, y)).toBe(255);
  expect(Math.min(...data)).toBeLessThan(60);
});
