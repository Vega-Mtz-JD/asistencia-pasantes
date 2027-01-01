import { expect, test } from "vitest";
import { readRange } from "@/lib/range";

const today = "2027-01-15";

test("sin fechas, el mes en curso hasta ayer", () => {
  expect(readRange(undefined, undefined, today)).toEqual({ from: "2027-01-01", to: "2027-01-14", error: null });
  expect(readRange("", "", today)).toEqual({ from: "2027-01-01", to: "2027-01-14", error: null });
});

test("el primer día del mes muestra el mes anterior", () => {
  expect(readRange(undefined, undefined, "2027-02-01")).toEqual({ from: "2027-01-01", to: "2027-01-31", error: null });
});

test("respeta las fechas pedidas, hasta ayer", () => {
  expect(readRange("2026-12-01", "2026-12-31", today)).toEqual({ from: "2026-12-01", to: "2026-12-31", error: null });
  expect(readRange("2027-01-04", "2027-01-04", today)).toEqual({ from: "2027-01-04", to: "2027-01-04", error: null });
  expect(readRange("2027-01-04", today, today).to).toBe("2027-01-14");
  expect(readRange("2027-01-04", "2030-01-01", today).to).toBe("2027-01-14");
  expect(readRange("2027-01-04", "", today)).toMatchObject({ from: "2027-01-04", to: "2027-01-14", error: null });
  expect(readRange("", "2026-12-20", today)).toMatchObject({ from: "2026-12-01", to: "2026-12-20", error: null });
});

test.each([
  ["2027-01-10", "2027-01-05", "La fecha inicial debe ser anterior a la final."],
  ["2027-01-15", "2027-01-15", "El informe llega hasta ayer. Elige una fecha anterior."],
  ["2027-02-30", "2027-03-01", "Revisa las fechas."],
  ["0000-01-01", "0000-06-01", "Revisa las fechas."],
  ["ayer", "", "Revisa las fechas."],
  [["2027-01-01", "2027-01-02"], "", "Revisa las fechas."],
  ["2017-01-01", "2027-01-01", "Elige como máximo un año."],
  ["2026-01-01", "2027-01-02", "Elige como máximo un año."],
])("%s a %s", (from, to, error) => {
  expect(readRange(from, to, today)).toEqual({ from: "2027-01-01", to: "2027-01-14", error });
});

test("un año bisiesto completo cabe", () => {
  expect(readRange("2024-01-01", "2024-12-31", today).error).toBeNull();
});
