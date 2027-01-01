import { expect, test } from "vitest";
import type { CalendarDay, CalendarState } from "@/lib/calendar";
import { datesOf } from "@/lib/month";
import { progressOf } from "@/lib/progress";

const month = (value: string, states: Record<number, [CalendarState, (1 | 2 | 3)?]>): CalendarDay[] =>
  datesOf(value).map((date, i) => {
    const [state = null, halves = 1] = states[i + 1] ?? [];
    return {
      date, state, status: "pending", holiday: null, segments: [], description: null, filledLater: false, corrected: false, comment: null,
      halfDays: state === "accepted" ? halves : null, suggested: state === "review" ? halves : null,
    };
  });

test("cuenta horas de planilla y días de un mes", () => {
  const progress = progressOf(month("2026-12", {
    1: ["accepted"], 2: ["accepted"], 3: ["accepted"], 4: ["accepted"], 7: ["accepted"], 8: ["empty"], 9: ["accepted", 2],
    10: ["accepted"], 11: ["fix"], 14: ["review"], 15: ["review"], 16: ["empty"], 25: ["holiday"],
  }));
  expect(progress).toMatchObject({
    acceptedHours: 32, reviewHours: 8, counts: { accepted: 7, review: 2, fix: 1, empty: 2, closed: 0 },
  });
  expect(progress.weeks.map(({ from, to, acceptedHours, reviewHours, state }) => [from.slice(8), to.slice(8), acceptedHours, reviewHours, state]))
    .toEqual([
      ["01", "06", 16, 0, "done"], ["07", "13", 16, 0, "fix"], ["14", "20", 0, 8, "empty"],
      ["21", "27", 0, 0, "none"], ["28", "31", 0, 0, "none"],
    ]);
});

test("el estado de la semana es lo que falta hacer primero", () => {
  const state = (...states: CalendarState[]) =>
    progressOf(month("2026-06", Object.fromEntries(states.map((one, i) => [i + 1, [one]])))).weeks[0].state;
  expect(state("accepted", "review")).toBe("review");
  expect(state("review", "empty", "fix")).toBe("fix");
  expect(state("accepted", "closed")).toBe("done");
  expect(state("holiday")).toBe("none");
});

test("un mes sin nada da ceros", () => {
  expect(progressOf(month("2026-02", {}))).toMatchObject({ acceptedHours: 0, reviewHours: 0, counts: { accepted: 0 } });
  expect(progressOf([]).weeks).toEqual([]);
});
