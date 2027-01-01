import { describe, expect, test } from "vitest";
import { locateMark, parseCoordinates } from "@/lib/location";
import { clientIp, isOfficeNetwork } from "@/server/request-info";

const office = { latitude: -16.5, longitude: -68.13, radiusMeters: 100 };
const at = (latitude: number, accuracy: number) =>
  locateMark(office, { latitude, longitude: -68.13, accuracy });

test("clasifica la ubicación según distancia y precisión", () => {
  expect(at(-16.5, 20)).toEqual({ result: "office", distanceMeters: 0, accuracyMeters: 20 });
  expect(at(-16.501, 50)).toEqual({ result: "imprecise", distanceMeters: 110, accuracyMeters: 50 });
  expect(at(-16.51, 50)).toEqual({ result: "far", distanceMeters: 1110, accuracyMeters: 50 });
  expect(at(-16.5, 500)).toEqual({ result: "imprecise", distanceMeters: 0, accuracyMeters: 500 });
  expect(locateMark(office, null)).toEqual({ result: "none", distanceMeters: null, accuracyMeters: null });
});

test("mide también de este a oeste y al otro lado del mundo", () => {
  const east = locateMark(office, { latitude: -16.5, longitude: -68.12, accuracy: 10 });
  expect(east).toMatchObject({ result: "far", distanceMeters: 1070 });
  expect(locateMark(office, { latitude: 16.5, longitude: 111.87, accuracy: 10 }).distanceMeters).toBeGreaterThan(20_000_000);
});

test("parseCoordinates acepta lo que copia un mapa", () => {
  expect(parseCoordinates(" -16.5, -68.13 ")).toEqual({ latitude: -16.5, longitude: -68.13 });
  for (const bad of ["", "-16.5", "-91, 0", "0, 181", "abc, 1", "-16,5, -68,13"])
    expect(parseCoordinates(bad), bad).toBeNull();
});

describe("red de oficina", () => {
  test("reconoce la misma dirección, y en IPv6 el mismo bloque", () => {
    const networks = ["200.87.1.2", "2800:cd0:1:2::5"];
    expect(isOfficeNetwork("200.87.1.2", networks)).toBe(true);
    expect(isOfficeNetwork("200.87.1.3", networks)).toBe(false);
    expect(isOfficeNetwork("2800:cd0:1:2:aa::9", networks)).toBe(true);
    expect(isOfficeNetwork("2800:cd0:1:3::5", networks)).toBe(false);
  });

  test("sin redes o sin dirección no afirma nada", () => {
    expect(isOfficeNetwork("200.87.1.2", [])).toBeNull();
    expect(isOfficeNetwork(null, ["200.87.1.2"])).toBeNull();
  });

  test("clientIp solo confía en una dirección única y válida", () => {
    const ip = (value?: string) => clientIp(new Headers(value ? { "x-forwarded-for": value } : {}));
    expect(ip("200.87.1.2")).toBe("200.87.1.2");
    expect(ip("::ffff:200.87.1.2")).toBe("200.87.1.2");
    expect(ip("2800:CD0:1:2:0:0:0:5")).toBe("2800:cd0:1:2::5");
    for (const bad of [undefined, "1.1.1.1, 2.2.2.2", "hola", "fe80::1%eth0"]) expect(ip(bad), bad).toBeNull();
  });
});
