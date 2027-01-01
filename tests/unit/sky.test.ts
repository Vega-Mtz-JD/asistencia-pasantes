import { expect, test } from "vitest";
import { contrastWithWhite, skyColors, stripBackdrop, textBackdrop } from "@/lib/sky";

test("el cielo del mediodía es azul y el de la noche no cambia", () => {
  expect(skyColors(13)).toEqual({ top: [16, 92, 200], bottom: [92, 176, 234] });
  expect(skyColors(0)).toEqual(skyColors(23));
});

test("contrastWithWhite sigue la fórmula de accesibilidad", () => {
  expect(contrastWithWhite([0, 0, 0])).toBeCloseTo(21, 5);
  expect(contrastWithWhite([255, 255, 255])).toBeCloseTo(1, 5);
});

test("el texto blanco se lee a cualquier hora", () => {
  for (let h = 0; h < 24; h += 0.25)
    expect(contrastWithWhite(textBackdrop(h)), `a las ${h}`).toBeGreaterThanOrEqual(4.5);
});

test("en la franja, el título se lee aunque quede sobre la nieve", () => {
  for (let h = 0; h < 24; h += 0.25)
    expect(contrastWithWhite(stripBackdrop(h)), `a las ${h}`).toBeGreaterThanOrEqual(4.5);
});
