import { expect, test } from "vitest";
import { validateProposed, type Proposed } from "@/lib/correction";

const current: Proposed = [{ start: "08:00", end: null }];

test("escribir qué hizo también es un cambio, si el día tiene horas", () => {
  expect(validateProposed([{ start: "08:00", end: null }], current, { described: true })).toBeNull();
  expect(validateProposed([], [], { described: true })).toBe("Escribe las horas de ese día.");
  expect(validateProposed([], [])).toBe("Escribe las horas de ese día.");
});


test.each<[string, Proposed]>([
  ["mañana y tarde", [{ start: "08:00", end: "12:00" }, { start: "14:30", end: "18:00" }]],
  ["último tramo abierto", [{ start: "08:00", end: "12:00" }, { start: "14:30", end: null }]],
  ["quitar todo", []],
])("acepta %s", (_, proposed) => expect(validateProposed(proposed, current)).toBeNull());

const order = "Cada tramo debe empezar después de que termina el anterior.";
test.each<[string, Proposed, string]>([
  ["tramos cruzados", [{ start: "08:00", end: "12:00" }, { start: "11:00", end: "13:00" }], order],
  ["tramos pegados", [{ start: "08:00", end: "12:00" }, { start: "12:00", end: "13:00" }], order],
  ["desorden", [{ start: "14:00", end: "18:00" }, { start: "08:00", end: "12:00" }], order],
  ["salida antes", [{ start: "12:00", end: "08:00" }], "La salida debe ser después de la llegada."],
  ["salida igual", [{ start: "08:00", end: "08:00" }], "La salida debe ser después de la llegada."],
  ["hora inválida", [{ start: "25:00", end: null }], "Escribe todas las horas."],
  ["hora vacía", [{ start: "", end: "12:00" }], "Escribe todas las horas."],
  ["abierto al medio", [{ start: "08:00", end: null }, { start: "14:00", end: "18:00" }], "Solo el último tramo puede quedar sin salida."],
  ["demasiados", Array.from({ length: 7 }, (_, i) => ({ start: `0${i}:00`, end: `0${i}:30` })), "Usa como máximo 6 tramos."],
  ["igual a lo actual", [{ start: "08:00", end: null }], "No cambiaste nada."],
])("rechaza %s", (_, proposed, message) => expect(validateProposed(proposed, current)).toBe(message));
