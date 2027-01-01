import { expect, test } from "vitest";
import { matrixDays, timelineHours } from "@/lib/matrix";
import type { CalendarState } from "@/lib/calendar";

// Del viernes 1 al domingo 10 de enero de 2027.
const month = (states: Record<number, CalendarState> = {}) => Array.from({ length: 10 }, (_, i) => ({
  date: `2027-01-${String(i + 1).padStart(2, "0")}`, state: states[i + 1] ?? null,
}));
const days = (people: Parameters<typeof matrixDays>[0]) => matrixDays(people, "2027-01-09").map(({ date }) => Number(date.slice(8)));

test("un fin de semana aparece solo si alguien tuvo algo ese día", () => {
  expect(days([{ month: month(), segments: [] }])).toEqual([1, 4, 5, 6, 7, 8]);
  expect(days([{ month: month({ 2: "review", 3: "holiday" }), segments: [] }])).toEqual([1, 2, 4, 5, 6, 7, 8]);
  expect(days([{ month: month(), segments: [{ start: "08:00", end: null, minutes: null }] }])).toEqual([1, 4, 5, 6, 7, 8, 9]);
  expect(days([])).toEqual([]);
});

test("dice qué días son de esta semana y cuáles comienzan otra", () => {
  const shown = matrixDays([{ month: month(), segments: [] }], "2027-01-05");
  expect(shown.map((day) => day.thisWeek)).toEqual([false, true, true, true, true, true]);
  expect(shown.map((day) => day.startsWeek)).toEqual([false, true, false, false, false, false]);
});

test("la línea de hoy va de 08 a 18 y se extiende si alguien marcó fuera", () => {
  const at = (start: string, end: string | null) => ({ start, end, minutes: null });
  expect(timelineHours([], "10:00")).toEqual([8, 18]);
  expect(timelineHours([at("08:00", "12:00")], "19:30")).toEqual([8, 18]);
  expect(timelineHours([at("06:40", "12:00"), at("14:00", "20:15")], "21:00")).toEqual([6, 21]);
  expect(timelineHours([at("17:00", null)], "19:30")).toEqual([8, 20]);
  expect(timelineHours([at("22:00", null)], "23:59")).toEqual([8, 24]);
});
