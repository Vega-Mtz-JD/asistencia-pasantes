import { describe, expect, test } from "vitest";
import { formatDuration, toSegments, type Mark } from "@/lib/workday";

/** Marca a una hora de La Paz (UTC-4). */
const mark = (kind: Mark["kind"], date: string, time: string): Mark => ({ kind, at: new Date(`${date}T${time}-04:00`) });

describe("tramos", () => {
  const day = "2027-01-05";

  test("cuenta minutos enteros, como se ven en pantalla", () => {
    expect(toSegments([mark("in", day, "08:02:50"), mark("out", day, "12:05:10")])).toEqual([
      { start: "08:02", end: "12:05", minutes: 243 },
    ]);
  });

  test("mañana y tarde son dos tramos; sin salida no suma", () => {
    expect(toSegments([
      mark("in", day, "08:00:00"), mark("out", day, "12:00:00"), mark("in", day, "14:30:00"),
    ])).toEqual([
      { start: "08:00", end: "12:00", minutes: 240 },
      { start: "14:30", end: null, minutes: null },
    ]);
    expect(toSegments([])).toEqual([]);
  });

  test("formatDuration", () => {
    expect([243, 60, 45, 0].map(formatDuration)).toEqual(["4 h 3 min", "1 h", "45 min", "0 min"]);
  });
});
