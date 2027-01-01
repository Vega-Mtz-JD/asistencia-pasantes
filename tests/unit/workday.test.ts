import { describe, expect, test } from "vitest";
import { formatDuration, monthDays, toSegments, type Mark } from "@/lib/workday";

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

describe("mes", () => {
  /** Laborables de un mes, como los guarda el servidor. */
  const weekdays = (month: string) =>
    new Set(Array.from({ length: 31 }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)
      .filter((date) => ![0, 6].includes(new Date(date).getUTCDay())));
  const full = (date: string) => [mark("in", date, "08:00:00"), mark("out", date, "12:00:00")];
  const build = (patch: Partial<Parameters<typeof monthDays>[0]> = {}) =>
    monthDays({
      month: "2027-01", today: "2027-01-13", from: "2027-01-01", to: null, reviews: new Map(), asked: new Set(),
      expected: weekdays(patch.month ?? "2027-01"),
      holidays: new Map([["2027-01-01", "Año Nuevo"]]), marks: new Map(), ...patch,
    });
  const dates = (days: ReturnType<typeof build>) => days.map((day) => Number(day.date.slice(8)));

  test("lista laborables pasados y feriados, del más reciente al más antiguo", () => {
    const days = build();
    // 2027-01-13 es miércoles; sin marcas, hoy no aparece.
    expect(dates(days)).toEqual([12, 11, 8, 7, 6, 5, 4, 1]);
    expect(days[0]).toEqual({ date: "2027-01-12", status: "no-record", segments: [], minutes: 0, holiday: null, review: "pending" });
    expect(days.at(-1)).toMatchObject({ status: "holiday", holiday: "Año Nuevo" });
  });

  test("un sábado aparece solo si tiene marcas, y un feriado conserva sus horas", () => {
    const days = build({ marks: new Map([["2027-01-09", full("2027-01-09")], ["2027-01-01", full("2027-01-01")]]) });
    expect(dates(days)).toContain(9);
    expect(days.at(-1)).toMatchObject({ status: "complete", minutes: 240, holiday: "Año Nuevo" });
  });

  test("una entrada abierta es trabajo en curso hoy y salida sin marcar ayer", () => {
    const open = (date: string) => [mark("in", date, "08:00:00")];
    const days = build({
      marks: new Map([["2027-01-13", open("2027-01-13")], ["2027-01-12", [...full("2027-01-12"), mark("in", "2027-01-12", "14:00:00")]]]),
    });
    expect(days[0]).toMatchObject({ date: "2027-01-13", status: "working", minutes: 0 });
    expect(days[1]).toMatchObject({ date: "2027-01-12", status: "missing-exit", minutes: 240 });
  });

  test("fuera de las fechas del pasante solo salen los días con marcas", () => {
    const days = build({
      from: "2027-01-06", to: "2027-01-08", marks: new Map([["2027-01-04", full("2027-01-04")]]),
    });
    expect(dates(days)).toEqual([8, 7, 6, 4]);
  });

  test("un mes futuro está vacío y febrero bisiesto llega al 29", () => {
    expect(build({ month: "2027-02" })).toEqual([]);
    expect(build({ month: "2028-02", today: "2028-03-01" })[0].date).toBe("2028-02-29");
  });
});
