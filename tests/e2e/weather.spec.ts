import { spawn, type ChildProcess } from "node:child_process";
import { expect, test } from "@playwright/test";
import { enter, resetDb, seedIntern } from "./helpers";

// Otro servidor, con la lluvia fija: las demás pruebas corren con el clima apagado.
const port = Number(process.env.E2E_PORT ?? 3100) + 50;
const baseURL = `http://localhost:${port}`;
const url = `${baseURL}/ingresar`;
test.use({ baseURL });
let server: ChildProcess;
test.beforeAll(async () => {
  server = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    env: { ...process.env, WEATHER: "rain", BETTER_AUTH_URL: baseURL }, stdio: "ignore",
  });
  await expect.poll(() => fetch(url).then((response) => response.status, () => 0), { timeout: 20_000 }).toBe(200);
});
test.afterAll(() => { server.kill(); });

test("con lluvia cambia el fondo y caen gotas, salvo que se pida quietud", async ({ page }) => {
  await page.goto(url);
  await expect(page.locator(".mountain")).toHaveAttribute("data-scene", /^lluvia/);
  const rain = page.locator("canvas");
  const drawn = () => rain.evaluate((canvas: HTMLCanvasElement) => canvas.width > 0 ? canvas.toDataURL() : "");
  const first = await drawn();
  await expect.poll(drawn).not.toBe(first);
  await expect(page.getByLabel("Correo")).toBeEditable();

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(url);
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeEnabled();
  await expect(page.locator(".mountain")).toHaveAttribute("data-scene", /^lluvia/);
  await expect(rain).toHaveCount(0);
});

test("en el inicio del pasante también llueve; en la franja de Mi QR no hay gotas", async ({ page }) => {
  await resetDb();
  await enter(page, await seedIntern("Ana"));
  await expect(page.locator(".mountain")).toHaveAttribute("data-scene", /^lluvia/);
  await expect(page.locator(".mountain canvas")).toHaveCount(1);
  await page.goto("/mi-qr");
  await expect(page.locator(".mountain")).toHaveAttribute("data-scene", /^lluvia/);
  await expect(page.locator(".mountain canvas")).toHaveCount(0);
});
