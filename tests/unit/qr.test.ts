import decodeQR from "qr/decode.js";
import { expect, test, vi } from "vitest";
import { createQr } from "@/server/qr";

vi.stubEnv("BETTER_AUTH_SECRET", "una-clave");
vi.stubEnv("BETTER_AUTH_URL", "https://asistencia-pasantes.vercel.app");

const ana = "0b54f3a5-0d5c-4b6e-9a53-3f0f3f6f7a11";

/** Dibuja el SVG en puntos, como lo vería una cámara. El trazo son rectángulos `M x y h w v h`. */
function read(svg: string): string {
  const side = Number(/viewBox="0 0 (\d+)/.exec(svg)![1]);
  const scale = 6;
  const width = side * scale;
  const data = new Uint8Array(width * width * 4).fill(255);
  let [x, y] = [0, 0];
  for (const [, move, dx, dy, w, h] of svg.matchAll(/([Mm])(-?\d+)[ ,]?(-?\d+)h(\d+)v(\d+)/g)) {
    [x, y] = move === "M" ? [+dx, +dy] : [x + +dx, y + +dy];
    for (let j = y * scale; j < (y + +h) * scale; j++)
      data.fill(0, (j * width + x * scale) * 4, (j * width + (x + +w) * scale) * 4);
    for (let j = y * scale; j < (y + +h) * scale; j++)
      for (let i = x * scale; i < (x + +w) * scale; i++) data[(j * width + i) * 4 + 3] = 255;
  }
  return decodeQR({ width, height: width, data });
}

test("la imagen contiene la dirección firmada y cambia cada 30 segundos", () => {
  const now = new Date("2027-01-05T12:00:00Z");
  const first = createQr(ana, now);
  const second = createQr(ana, new Date(now.getTime() + 30_000));
  expect(first.url).toMatch(/^https:\/\/asistencia-pasantes\.vercel\.app\/qr\//);
  expect(first.svg).not.toBe(second.svg);
  expect(read(first.svg)).toBe(first.url);
});
