import { expect, test } from "@playwright/test";
import { createQr } from "@/server/qr";
import { enter, expectNoSidewaysScroll, resetDb, seedAccount, seedIntern, signIn } from "./helpers";

test.beforeEach(async ({ page }) => {
  await resetDb();
  await page.setViewportSize({ width: 375, height: 812 });
});

const EXPIRED = "El QR ya venció. Pide al pasante que lo muestre de nuevo.";

test("el pasante muestra su QR, que se renueva y se oculta sin internet", async ({ page, context }) => {
  await page.clock.install();
  await enter(page, await seedIntern("Ana"));
  await page.getByRole("link", { name: "Mostrar mi QR" }).click();
  const code = page.getByRole("img", { name: "Código QR para verificar tu asistencia" });
  await expect(code).toBeVisible();
  await expect(page.getByRole("main").getByText("Ana", { exact: true })).toBeVisible();
  await expectNoSidewaysScroll(page);
  const first = await code.getAttribute("src");
  await page.waitForTimeout(1100); // La firma cambia con cada segundo del servidor.
  await page.clock.fastForward(31_000);
  await expect(code).not.toHaveAttribute("src", first!);

  await context.setOffline(true);
  await page.clock.fastForward(40_000);
  await expect(code).toBeVisible();
  await page.clock.fastForward(30_000);
  await expect(page.getByText("Sin conexión. Tu QR volverá cuando regrese el internet.")).toBeVisible();
  await expect(code).toHaveCount(0);
  await context.setOffline(false);
  await page.clock.fastForward(2_000);
  await expect(code).toBeVisible();
});

for (const role of ["staff", "supervisor", "admin", "viewer"] as const)
  test(`${role} no tiene QR`, async ({ page }) => {
    await enter(page, await seedAccount(role, "Luis"));
    expect((await page.request.get("/api/qr")).status()).toBe(401);
    await page.goto("/mi-qr");
    await expect(page).toHaveURL("/sin-permiso");
  });

test("sin sesión, el QR no se entrega", async ({ request }) => {
  expect((await request.get("/api/qr")).status()).toBe(401);
});

test("quien escanea sin sesión ingresa y llega a verificar", async ({ page }) => {
  const ana = await seedIntern("Ana");
  const luis = await seedAccount("staff", "Luis");
  await page.goto(createQr(ana.userId).url);
  await expect(page).toHaveURL("/ingresar");
  await page.getByLabel("Correo").fill(luis.email);
  await page.getByLabel("Contraseña").fill(luis.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL("/verificar");
  await expect(page.getByText(EXPIRED)).toHaveCount(0);
});

test("también si debe cambiar su clave temporal", async ({ page }) => {
  const ana = await seedIntern("Ana");
  const luis = await seedAccount("staff", "Luis", { ready: false });
  await page.goto(createQr(ana.userId).url);
  await page.getByLabel("Correo").fill(luis.email);
  await page.getByLabel("Contraseña").fill(luis.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL("/cambiar-clave");
  await page.getByLabel("Contraseña actual").fill(luis.password);
  await page.getByLabel("Contraseña nueva", { exact: true }).fill("una-clave-nueva-1");
  await page.getByLabel("Repite la contraseña nueva").fill("una-clave-nueva-1");
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(page).toHaveURL("/verificar");
});

test("un QR vencido o alterado lo dice y olvida el escaneo anterior", async ({ page, context }) => {
  const ana = await seedIntern("Ana");
  await signIn(page, await seedAccount("staff", "Luis"));
  await expect(page).toHaveURL("/inicio");
  await page.goto(createQr(ana.userId).url);
  await expect(page).toHaveURL("/verificar");
  const scan = async () => (await context.cookies()).find((cookie) => cookie.name === "escaneo");
  expect(await scan()).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  await page.goto(createQr(ana.userId, new Date(Date.now() - 62_000)).url);
  await expect(page.getByText(EXPIRED)).toBeVisible();
  expect(await scan()).toBeUndefined();
  await page.goto(`${createQr(ana.userId).url}x`);
  await expect(page.getByText(EXPIRED)).toBeVisible();
});
