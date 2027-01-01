import { statSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { expect, test } from "vitest";
import { SCENE, sceneAt, SCENES } from "@/lib/scene";

test.each([
  [0, "noche"], [5.49, "noche"], [5.5, "amanecer"], [7.49, "amanecer"], [7.5, "dia"], [12, "dia"],
  [15.5, "tarde"], [17.75, "atardecer"], [18.99, "atardecer"], [19, "noche"], [23.9, "noche"],
])("a las %s se ve %s", (hour, scene) => expect(sceneAt(hour)).toBe(scene));

test("el clima cambia el fondo, y de noche las nubes no se notan", () => {
  expect(sceneAt(12, "cloudy")).toBe("nublado");
  expect(sceneAt(18, "cloudy")).toBe("nublado");
  expect(sceneAt(22, "cloudy")).toBe("noche");
  expect(sceneAt(6, "rain")).toBe("lluvia");
  expect(sceneAt(22, "rain")).toBe("lluvia-noche");
});

test.each(SCENES)("%s existe, pesa poco y tiene el mismo marco que los demás", async (id) => {
  const file = (path: string) => join(process.cwd(), "public", path);
  const { sky, front, skySmall, frontSmall } = SCENE[id];
  const weigh = (...paths: string[]) => paths.reduce((sum, path) => sum + statSync(file(path)).size, 0) / 1024;
  expect(weigh(sky, front)).toBeLessThan(550);
  expect(weigh(skySmall, frontSmall)).toBeLessThan(250);
  for (const [path, width, height] of [[sky, 1920, 1423], [front, 1920, 1423], [skySmall, 1200, 1484], [frontSmall, 1200, 1484]] as const)
    expect(await sharp(file(path)).metadata()).toMatchObject({ format: "webp", width, height });
});
