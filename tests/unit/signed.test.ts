import { afterEach, expect, test, vi } from "vitest";
import { readSigned, sign } from "@/server/signed";

const now = new Date("2027-01-05T12:00:00Z");
const after = (seconds: number) => new Date(now.getTime() + seconds * 1000);

vi.stubEnv("BETTER_AUTH_SECRET", "una-clave");
afterEach(() => void vi.stubEnv("BETTER_AUTH_SECRET", "una-clave"));

test("se lee hasta que vence", () => {
  const token = sign("qr", "ana", now);
  expect(readSigned("qr", token, 60, now)).toBe("ana");
  expect(readSigned("qr", token, 60, after(60))).toBe("ana");
  expect(readSigned("qr", token, 60, after(61))).toBeNull();
});

test("no sirve para otro propósito, ni alterado, ni vacío, ni del futuro", () => {
  const token = sign("qr", "ana", now);
  expect(readSigned("scan", token, 60, now)).toBeNull();
  for (const bad of ["", ".", "..", "ana", token.replace("ana", "eva"), `${token}a`, token.slice(0, -1), `${token.slice(0, -1)}ñ`])
    expect(readSigned("qr", bad, 60, now), bad).toBeNull();
  expect(readSigned("qr", sign("qr", "ana", after(60)), 60, now)).toBeNull();
});

test("no sirve con otra clave, y sin clave no se firma", () => {
  const token = sign("qr", "ana", now);
  vi.stubEnv("BETTER_AUTH_SECRET", "otra-clave");
  expect(readSigned("qr", token, 60, now)).toBeNull();
  vi.stubEnv("BETTER_AUTH_SECRET", "");
  expect(() => sign("qr", "ana", now)).toThrow("BETTER_AUTH_SECRET");
});
