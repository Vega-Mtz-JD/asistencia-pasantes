import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { SCENE, sceneAt, SCENES } from "@/lib/scene";
import { laPazHour } from "@/lib/time";
import { assignments } from "@/db/schema";
import { db, enter, expectNoSidewaysScroll, resetDb, seedAccount, seedIntern } from "./helpers";

const laptop = { width: 1440, height: 900 };
const phone = { width: 360, height: 640 };
const mountain = (page: Page) => page.locator(".mountain");
const layer = (page: Page, i: number) => mountain(page).locator(".mountain-layer").nth(i);
const shift = (item: Locator) => item.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).f);
/** El código ya cargó cuando se puede ingresar. */
const ready = (page: Page) => expect(page.getByRole("button", { name: "Ingresar" })).toBeEnabled();

for (const [viewport, files] of [[laptop, ["sky", "front"]], [phone, ["skySmall", "frontSmall"]]] as const)
  test(`a ${viewport.width} px solo baja el fondo de esta hora, en su tamaño`, async ({ browser }) => {
    // Con un navegador nuevo: al cambiar el tamaño de la ventana, Chromium pide los dos.
    const page = await browser.newPage({ viewport });
    const asked: string[] = [];
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith("/fondos/")) asked.push(pathname);
    });
    await page.goto("/ingresar", { waitUntil: "networkidle" });
    const now = SCENE[sceneAt(laPazHour(new Date()))];
    expect(asked.sort()).toEqual(files.map((file) => now[file]).sort());
    await page.close();
  });

test("con la página abierta, el fondo cambia cuando llega la hora", async ({ page }) => {
  await page.clock.install();
  await page.goto("/ingresar");
  await ready(page);
  const before = await mountain(page).getAttribute("data-scene");
  await page.clock.fastForward("12:00:00");
  const later = sceneAt((laPazHour(new Date()) + 12) % 24);
  expect(later).not.toBe(before);
  await expect(mountain(page)).toHaveAttribute("data-scene", later);
});

test("el cielo y la montaña se mueven distinto, y nada se mueve si se pidió quietud", async ({ page }) => {
  await page.setViewportSize(laptop);
  await page.goto("/ingresar");
  await ready(page);
  await page.mouse.move(700, 40);
  await expect.poll(() => shift(layer(page, 0))).toBeLessThan(-2);
  expect(await shift(layer(page, 2))).toBeGreaterThan(2);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ingresar");
  await ready(page);
  await page.mouse.move(700, 40);
  await page.waitForTimeout(300);
  for (const i of [0, 1, 2]) expect(await shift(layer(page, i))).toBe(0);
  expect(await mountain(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
});

test("sin las imágenes se puede ingresar igual", async ({ page }) => {
  await resetDb();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/fondos/*", (route) => route.abort());
  await enter(page, await seedIntern("Ana"));
  await expect(page.getByRole("button", { name: "Llegué" })).toBeEnabled();
  expect(await mountain(page).evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("linear-gradient");
  expect(errors).toEqual([]);
});

/** Contraste entre el blanco y lo más claro que hay detrás de un texto, sin contar un 2 % de puntos sueltos. */
async function contrastBehind(page: Page, text: Locator) {
  const box = (await text.boundingBox())!;
  const size = page.viewportSize()!;
  const x = Math.max(0, box.x), y = Math.max(0, box.y);
  const clip = { x, y, width: Math.min(box.x + box.width, size.width) - x, height: Math.min(box.y + box.height, size.height) - y };
  const pixels = await sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer();
  const light = (value: number) => ((value /= 255) <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const all: number[] = [];
  for (let i = 0; i < pixels.length; i += 3)
    all.push(0.2126 * light(pixels[i]) + 0.7152 * light(pixels[i + 1]) + 0.0722 * light(pixels[i + 2]));
  all.sort((a, b) => a - b);
  return 1.05 / (all[Math.floor(all.length * 0.98)] + 0.05);
}

const tablet = { width: 768, height: 1024 };
const SCREENS = ["ingreso", "pasante", "llegada", "equipo", "error"] as const;
for (const [name, size] of Object.entries({ laptop, tablet, phone })) for (const screen of SCREENS)
  test(`el texto sobre la foto se lee con todos los fondos (${screen}, ${name})`, async ({ page }) => {
    await resetDb();
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const check = async (path: string) => {
      await page.goto(path);
      await page.addStyleTag({ content: "[data-on-photo] { color: transparent !important; text-shadow: none !important }" });
      const texts = page.locator("[data-on-photo]:visible");
      expect(await texts.count(), path).toBeGreaterThan(0);
      for (const id of SCENES) {
        // Pone otro fondo, con su velo, sin esperar a esa hora.
        await mountain(page).evaluate(async (el, { id, veil }) => {
          el.querySelector<HTMLElement>(".mountain-veil")!.style.opacity = String(veil);
          const swap = (url: string) => url.replace(/fondos\/.*?-(cielo|montana)/, `fondos/${id}-$1`);
          await Promise.all([...el.querySelectorAll("img")].map((image) => {
            const source = image.parentElement!.querySelector("source")!;
            source.srcset = swap(source.srcset);
            image.src = swap(image.src);
            return image.decode();
          }));
        }, { id, veil: SCENE[id].veil });
        for (const text of await texts.all()) {
          const least = (await text.getAttribute("data-on-photo")) === "large" ? 3 : 4.5;
          expect.soft(await contrastBehind(page, text), `${path}, ${id}: ${await text.textContent()}`).toBeGreaterThanOrEqual(least);
        }
      }
    };
    if (screen === "ingreso") return check("/ingresar");
    const ana = await seedIntern("Ana");
    if (screen === "error") {
      await enter(page, ana);
      return check("/no-existe");
    }
    if (screen === "llegada") {
      await enter(page, ana);
      await page.getByRole("button", { name: "Llegué" }).click();
      await expect(page.getByRole("button", { name: "Me voy" })).toBeEnabled();
      await expect(page.locator("[data-on-photo]").filter({ hasText: "Llegaste" })).toBeVisible();
      return check("/inicio");
    }
    if (screen === "pasante") {
      await enter(page, ana);
      await expectNoSidewaysScroll(page);
      await check("/inicio");
      return check("/mi-qr");
    }
    const eva = await seedAccount("supervisor", "Eva");
    await db.insert(assignments).values({ assigneeId: eva.userId, internId: ana.userId });
    await enter(page, eva);
    await expect(page.getByText("están ahora")).toBeVisible();
    await check("/inicio");
  });
