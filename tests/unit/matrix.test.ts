import { expect, test } from "vitest";
import { matrixDays, timelineHours, timelineLabels } from "@/lib/matrix";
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

test("al comenzar un mes, la semana conserva los días del mes anterior, marcados aparte", () => {
  const week = ["2027-04-26", "2027-04-27", "2027-04-28", "2027-04-29", "2027-04-30", "2027-05-01", "2027-05-02", "2027-05-03"];
  const shown = matrixDays([{ month: week.map((date) => ({ date, state: null })), segments: [] }], "2027-05-01");
  expect(shown.map(({ date, thisWeek, thisMonth }) => [date.slice(5), thisWeek, thisMonth])).toEqual([
    ["04-26", true, false], ["04-27", true, false], ["04-28", true, false], ["04-29", true, false], ["04-30", true, false],
    ["05-03", false, true],
  ]);
});

test("la hora del medio es la del medio", () => {
  expect(timelineLabels(8, 18)).toEqual(["08:00", "13:00", "18:00"]);
  expect(timelineLabels(8, 19)).toEqual(["08:00", "13:30", "19:00"]);
});

test("la línea de hoy va de 08 a 18 y se extiende si alguien marcó fuera", () => {
  const at = (start: string, end: string | null) => ({ start, end, minutes: null });
  expect(timelineHours([], "10:00")).toEqual([8, 18]);
  expect(timelineHours([at("08:00", "12:00")], "19:30")).toEqual([8, 18]);
  expect(timelineHours([at("06:40", "12:00"), at("14:00", "20:15")], "21:00")).toEqual([6, 21]);
  expect(timelineHours([at("17:00", null)], "19:30")).toEqual([8, 20]);
  expect(timelineHours([at("22:00", null)], "23:59")).toEqual([8, 24]);
});
