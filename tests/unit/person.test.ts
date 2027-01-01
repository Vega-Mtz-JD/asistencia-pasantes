import { expect, test } from "vitest";
import { hueOf, HUES, initialsOf } from "@/lib/person";

test.each([
  ["Ana Quispe Mamani", "AQ"], ["Ana", "A"], ["  ", "?"], ["", "?"], ["Ángel Ñuflo", "ÁÑ"], ["  luis   choque ", "LC"],
])("las iniciales de «%s» son %s", (name, initials) => expect(initialsOf(name)).toBe(initials));

test("cada persona tiene siempre el mismo color, y los colores se reparten", () => {
  expect(hueOf("abc")).toBe(hueOf("abc"));
  const used = new Set(Array.from({ length: 60 }, (_, i) => hueOf(`persona-${i}`)));
  expect([...used].sort()).toEqual(Array.from({ length: HUES }, (_, i) => i));
});
