import { expect, test } from "vitest";
import { describeShifts, isUsual, scheduledHalves, sheetHours, suggestHalves } from "@/lib/shift";

const half = [{ startTime: "08:30", endTime: "12:30" }];
const full = [...half, { startTime: "14:30", endTime: "18:30" }];

test("medio tiempo es un medio día y tiempo completo son dos", () => {
  expect([[], half, full].map(scheduledHalves)).toEqual([0, 1, 2]);
  expect(scheduledHalves([{ startTime: "08:00", endTime: "09:00" }])).toBe(1);
});

test.each([[0, 1], [60, 1], [220, 1], [359, 1], [360, 2], [438, 2], [480, 2], [599, 2], [600, 3], [720, 3], [900, 3]])(
  "%i minutos sugieren %i medios días", (minutes, halves) => expect(suggestHalves(minutes)).toBe(halves));

test("es un día normal si lo trabajado coincide con su horario", () => {
  expect([119, 120, 220, 300, 359, 360].map((minutes) => isUsual(minutes, half))).toEqual([false, true, true, true, true, false]);
  expect([240, 359, 360, 480, 599, 600].map((minutes) => isUsual(minutes, full))).toEqual([false, false, true, true, true, false]);
  expect(isUsual(240, [])).toBe(false);
});

test("describe un total", () => {
  const texts = [[0, 0], [1, 0], [0, 1], [20, 2]].map(([halfDays, fullDays]) => describeShifts({ halfDays, fullDays }));
  expect(texts).toEqual(["0 días", "1 medio día", "1 día completo", "20 medios días y 2 días completos"]);
  expect(sheetHours({ halfDays: 20, fullDays: 2 })).toBe(96);
});
