import { describe, expect, test } from "vitest";
import type { ReviewStatus } from "@/lib/day";
import { dayFigures, formatDifference, totalsOf, type ReportDay } from "@/lib/report";
import type { Halves } from "@/lib/shift";
import type { Segment } from "@/lib/workday";

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
/** "08:02-12:05"; sin salida, "08:02-". */
const segment = (text: string): Segment => {
  const [start, end] = text.split("-");
  return { start, end: end || null, minutes: end ? minutes(end) - minutes(start) : null };
};
const morning = { toleranceMinutes: 15, blocks: [{ startTime: "08:00", endTime: "12:00" }] };
const day = (date: string, status: ReviewStatus, times: string[], extra: Partial<ReportDay> = {}): ReportDay =>
  ({ date, status, segments: times.map(segment), holiday: null, schedule: morning, ...extra });

const week = [
  day("2027-01-04", "accepted", ["08:02-12:05"]),
  day("2027-01-05", "accepted", ["08:20-12:00"]),
  day("2027-01-06", "absent", []),
  day("2027-01-07", "justified", []),
  day("2027-01-08", "pending", ["08:15-12:00"]),
];

describe("cuentas del informe", () => {
  test("cada día de una semana", () => {
    expect(week.map(dayFigures)).toEqual([
      { kind: "attended", minutes: 243, expectedMinutes: 240, lateMinutes: 0, missingExit: false, halves: 1 },
      { kind: "attended", minutes: 220, expectedMinutes: 240, lateMinutes: 20, missingExit: false, halves: 1 },
      { kind: "absent", minutes: 0, expectedMinutes: 240, lateMinutes: 0, missingExit: false, halves: 0 },
      { kind: "justified", minutes: 0, expectedMinutes: 0, lateMinutes: 0, missingExit: false, halves: 0 },
      { kind: "attended", minutes: 225, expectedMinutes: 240, lateMinutes: 0, missingExit: false, halves: 0 },
    ]);
  });

  test("el total separa lo aceptado de lo que falta revisar", () => {
    expect(totalsOf(week)).toEqual({
      attended: 3, absent: 1, justified: 1, unrecorded: 0, lateDays: 1, lateMinutes: 20,
      acceptedMinutes: 463, openMinutes: 225, differenceMinutes: -257, openDays: 1, halfDays: 2, fullDays: 0,
    });
    expect(totalsOf([])).toEqual({
      attended: 0, absent: 0, justified: 0, unrecorded: 0, lateDays: 0, lateMinutes: 0,
      acceptedMinutes: 0, openMinutes: 0, differenceMinutes: 0, openDays: 0, halfDays: 0, fullDays: 0,
    });
  });

  test("la planilla suma lo que decidió el supervisor; si no lo guardó, la sugerencia; nunca lo abierto", () => {
    const halves = (status: ReviewStatus, times: string[], halfDays: Halves | null = null) =>
      dayFigures(day("2027-01-06", status, times, { halfDays })).halves;
    expect(halves("accepted", ["08:00-12:00"], 2)).toBe(2);
    expect(halves("accepted", ["08:00-12:00", "14:00-18:00"])).toBe(2);
    expect(halves("accepted", ["08:00-"])).toBe(1);
    expect(halves("pending", ["08:00-12:00"])).toBe(0);
    expect(halves("absent", ["08:00-12:00"])).toBe(0);
    const days = ([1, 1, 2, 3] as const).map((halfDays) => day("2027-01-06", "accepted", ["08:00-12:00"], { halfDays }));
    expect(totalsOf(days)).toMatchObject({ halfDays: 3, fullDays: 2 });
  });

  test.each(["pending", "observed", "answered"] as const)("sin marcas y %s no es una falta", (status) => {
    expect(dayFigures(day("2027-01-06", status, [])).kind).toBe("unrecorded");
    expect(totalsOf([day("2027-01-06", status, [])])).toMatchObject({ unrecorded: 1, absent: 0, differenceMinutes: 0, openDays: 1 });
  });

  test("sin marcas un día que no se lo esperaba no es «sin registro», pero sigue por revisar", () => {
    const sunday = day("2027-01-10", "answered", [], { schedule: null });
    const holiday = day("2027-01-06", "observed", [], { schedule: null, holiday: "Feriado" });
    expect(dayFigures(sunday).kind).toBe("unexpected");
    expect(totalsOf([sunday, holiday])).toEqual({ ...totalsOf([]), openDays: 2 });
    // Nadie falta un día en que no se lo esperaba.
    expect(dayFigures({ ...sunday, status: "absent" }).kind).toBe("unexpected");
    expect(dayFigures({ ...sunday, status: "justified" }).kind).toBe("justified");
  });

  test("un día cerrado como no vino no suma, aunque tenga marcas", () => {
    expect(dayFigures(day("2027-01-06", "absent", ["09:00-12:00"]))).toMatchObject({ kind: "absent", minutes: 0, lateMinutes: 0 });
  });

  test("sin salida cuenta como asistido, con cero en el tramo abierto", () => {
    expect(dayFigures(day("2027-01-06", "pending", ["08:00-10:00", "10:30-"])))
      .toMatchObject({ kind: "attended", minutes: 120, missingExit: true });
  });

  test("con dos tramos, llegar solo a la tarde es un atraso desde el primero", () => {
    const both = { toleranceMinutes: 15, blocks: [...morning.blocks, { startTime: "14:00", endTime: "18:00" }] };
    expect(dayFigures(day("2027-01-06", "pending", ["14:00-18:00"], { schedule: both })))
      .toMatchObject({ expectedMinutes: 480, lateMinutes: 360 });
  });

  test("un día en que no se lo esperaba suma entero a favor y sin atraso", () => {
    const sunday = day("2027-01-10", "accepted", ["10:00-12:00"], { schedule: null });
    expect(dayFigures(sunday)).toMatchObject({ expectedMinutes: 0, lateMinutes: 0 });
    expect(totalsOf([sunday]).differenceMinutes).toBe(120);
  });

  test("formatDifference", () => {
    expect([135, -257, 0].map(formatDifference)).toEqual(["+2 h 15 min", "−4 h 17 min", "0 min"]);
  });
});
