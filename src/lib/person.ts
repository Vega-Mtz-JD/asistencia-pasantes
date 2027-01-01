/** Hasta dos iniciales para el círculo de una persona. */
export const initialsOf = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0] ?? "").join("").toLocaleUpperCase("es") || "?";

export const HUES = 6;

/** Color fijo de una persona, de 0 a 5. */
export function hueOf(id: string): number {
  let sum = 0;
  for (const letter of id) sum = (sum * 31 + letter.codePointAt(0)!) >>> 0;
  return sum % HUES;
}
