import { expect, test } from "vitest";
import { assertTestDatabase } from "../test-database";

test("se niega a usar una base que no es de pruebas", () => {
  expect(() => assertTestDatabase("postgres://u:p@h/asistencia")).toThrow("_test");
  expect(() => assertTestDatabase(undefined)).toThrow("_test");
  expect(assertTestDatabase("postgres://u:p@h/asistencia_test")).toContain("asistencia_test");
});
