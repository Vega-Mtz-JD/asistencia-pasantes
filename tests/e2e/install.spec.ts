import { expect, test } from "@playwright/test";

test("se puede instalar: manifiesto e iconos, sin haber ingresado", async ({ page }) => {
  await page.goto("/ingresar");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const response = await page.request.get(href!, { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ lang: "es", start_url: "/inicio", display: "standalone" });
  expect(manifest.icons.map((icon: { purpose?: string }) => icon.purpose ?? "any").sort()).toEqual(["any", "any", "maskable"]);

  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  for (const { src, sizes } of [...manifest.icons, { src: apple, sizes: "180x180" }]) {
    const icon = await page.request.get(src, { maxRedirects: 0 });
    expect(icon.status(), src).toBe(200);
    // Ancho y alto van en los bytes 16 a 24 de un PNG.
    const png = await icon.body();
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, src).toBe(sizes);
  }
});
