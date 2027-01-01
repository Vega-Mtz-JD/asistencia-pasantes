import { expect, test } from "vitest";
import { shiftProgress } from "@/lib/shift-progress";

const block = (startTime: string, endTime: string) => ({ startTime, endTime });

test("sin horario no hay barra", () => expect(shiftProgress([], 100)).toBeNull());

test.each([
  [[block("08:00", "12:00")], 220, 92, "3 h 40 min de 4 h"],
  [[block("08:00", "12:00"), block("14:00", "18:00")], 240, 50, "4 h de 8 h"],
  [[block("08:00", "12:00")], 300, 100, "5 h de 4 h"],
  [[block("08:00", "12:00")], 0, 0, "0 min de 4 h"],
])("%j con %i minutos", (schedule, minutes, percent, label) =>
  expect(shiftProgress(schedule, minutes)).toEqual({ percent, label }));
