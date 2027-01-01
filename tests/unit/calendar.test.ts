import { describe, expect, test } from "vitest";
import { calendarState } from "@/lib/calendar";

const base = {
  date: "2027-01-06", today: "2027-01-11", status: "pending" as const, hasMarks: false, missingExit: false,
  expected: true, holiday: false, pendingCorrection: false,
};
const marked = { ...base, hasMarks: true };

describe("el color de un día", () => {
  test.each([
    ["futuro", { ...base, date: "2027-01-12" }, null],
    ["feriado futuro", { ...base, date: "2027-01-12", holiday: true }, "holiday"],
    ["aceptado", { ...marked, status: "accepted" }, "accepted"],
    ["no vino", { ...base, status: "absent" }, "closed"],
    ["justificado en feriado", { ...base, status: "justified", holiday: true }, "closed"],
    ["corrección enviada", { ...base, pendingCorrection: true }, "review"],
    ["corrección enviada de un día sin salida", { ...marked, missingExit: true, pendingCorrection: true }, "review"],
    ["le pidieron corregir", { ...marked, status: "observed" }, "fix"],
    ["hoy", { ...marked, date: "2027-01-11" }, null],
    ["hoy, en feriado", { ...base, date: "2027-01-11", holiday: true }, "holiday"],
    ["respondió", { ...base, status: "answered" }, "review"],
    ["respondió y no marcó la salida", { ...marked, status: "answered", missingExit: true }, "review"],
    ["feriado", { ...base, holiday: true }, "holiday"],
    ["esperado sin marcas", base, "empty"],
    ["no le tocaba", { ...base, expected: false }, null],
    ["sin salida", { ...marked, missingExit: true }, "fix"],
    ["completo", marked, "review"],
    ["completo en feriado", { ...marked, holiday: true }, "review"],
  ] as const)("%s", (_, day, state) => expect(calendarState(day)).toBe(state));
});
