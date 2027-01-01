import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { verifications, user } from "@/db/schema";
import { mark } from "@/server/attendance";
import { createQr } from "@/server/qr";
import { sign } from "@/server/signed";
import { db, enter, expectNoSidewaysScroll, resetDb, seedAccount, seedIntern } from "./helpers";

test.beforeEach(async ({ page }) => {
  await resetDb();
  await page.setViewportSize({ width: 375, height: 812 });
});

const arrive = (internId: string) =>
  mark(internId, { kind: "in", requestId: crypto.randomUUID(), position: null, ip: null, deviceId: "x" });
const verifyButton = (page: Page) => page.getByRole("button", { name: "Verificar" });
const alert = (page: Page) => page.getByRole("main").getByRole("alert");

test("un funcionario verifica y el pasante lo ve", async ({ page, browser, baseURL }) => {
  const ana = await seedIntern("Ana");
  await arrive(ana.userId);
  await enter(page, await seedAccount("staff", "Luis"));
  await expect(page.getByText("Para verificar a un pasante, abre la cámara de tu celular y apunta a su QR.")).toBeVisible();
  await page.goto(createQr(ana.userId).url);
  const main = page.getByRole("main");
  await expect(main.getByText("Ana", { exact: true })).toBeVisible();
  await expect(main.getByText("Área de Ana")).toBeVisible();
  await expect(main.getByText(/^Llegada a las \d\d:\d\d$/)).toBeVisible();
  await expectNoSidewaysScroll(page);
  await verifyButton(page).click();
  await expect(main.getByText(/^Verificado a las \d\d:\d\d$/)).toBeVisible();
  await expect(verifyButton(page)).toHaveCount(0);

  const phone = await browser.newPage({ baseURL });
  await enter(phone, ana);
  await expect(phone.getByRole("listitem").filter({ hasText: "Llegada" })).toContainText("verificó Luis");
  await phone.close();
});

test("si no marcó hoy, lo dice y deja actualizar", async ({ page }) => {
  const ana = await seedIntern("Ana");
  await enter(page, await seedAccount("supervisor", "Eva"));
  await page.goto(createQr(ana.userId).url);
  await expect(page.getByText("Ana todavía no marcó hoy. Pídele que marque primero.")).toBeVisible();
  await expect(verifyButton(page)).toHaveCount(0);
  await arrive(ana.userId);
  await page.getByRole("button", { name: "Actualizar" }).click();
  await expect(verifyButton(page)).toBeVisible();
});

for (const role of ["admin", "viewer", "intern"] as const)
  test(`${role} no verifica`, async ({ page }) => {
    await enter(page, role === "intern" ? await seedIntern("Ana") : await seedAccount(role, "Luis"));
    await page.goto("/verificar");
    await expect(page).toHaveURL("/sin-permiso");
  });

test("sin escaneo explica cómo hacerlo; con una cuenta desactivada lo dice", async ({ page }) => {
  const ana = await seedIntern("Ana");
  await enter(page, await seedAccount("staff", "Luis"));
  await page.goto("/verificar");
  await expect(page.getByText("Para verificar a un pasante, abre la cámara de tu celular y apunta a su QR.")).toBeVisible();
  await db.update(user).set({ active: false }).where(eq(user.id, ana.userId));
  await page.goto(createQr(ana.userId).url);
  await expect(page.getByText("Esa cuenta no está activa o le faltan datos. Avisa al administrador.")).toBeVisible();
});

test("un escaneo viejo, o de otro pasante, no verifica", async ({ page, context, baseURL }) => {
  const ana = await seedIntern("Ana");
  const beto = await seedIntern("Beto");
  await arrive(ana.userId);
  await arrive(beto.userId);
  await enter(page, await seedAccount("staff", "Luis"));
  const scan = (internId: string, minutes: number) =>
    context.addCookies([{ name: "escaneo", url: baseURL!, value: sign("scan", internId, new Date(Date.now() - minutes * 60_000)) }]);
  await page.goto(createQr(ana.userId).url);
  await expect(verifyButton(page)).toBeVisible();
  await scan(ana.userId, 11);
  await verifyButton(page).click();
  await expect(alert(page)).toHaveText("Pasó mucho tiempo. Escanea el QR de nuevo.");
  // En otra pestaña escaneó a Beto, pero esta pantalla muestra a Ana.
  await scan(beto.userId, 0);
  await verifyButton(page).click();
  await expect(alert(page)).toHaveText("Después escaneaste a otra persona. Escanea el QR de nuevo.");
  expect(await db.select().from(verifications)).toHaveLength(0);
});
