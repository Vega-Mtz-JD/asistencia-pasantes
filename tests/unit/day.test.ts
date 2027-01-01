import { expect, test } from "vitest";
import { allowedDecisions, canAcceptAll, reviewedThrough, type ReviewStatus } from "@/lib/day";

test.each<[ReviewStatus, boolean, string[]]>([
  ["pending", true, ["accept", "observe"]],
  ["pending", false, ["absent", "justify", "observe"]],
  ["observed", true, ["accept", "absent", "justify"]],
  ["observed", false, ["absent", "justify"]],
  ["answered", true, ["accept", "observe", "absent", "justify"]],
  ["answered", false, ["absent", "justify", "observe"]],
  ["accepted", true, ["reopen"]],
  ["absent", false, ["reopen"]],
  ["justified", true, ["reopen"]],
])("%s con marcas=%s permite %j", (status, hasMarks, expected) => {
  expect(allowedDecisions(status, { hasMarks })).toEqual(expected);
});

test("lo que envió el pasante se acepta o se pide corregir", () => {
  for (const status of ["pending", "answered"] as const)
    for (const hasMarks of [true, false])
      expect(allowedDecisions(status, { hasMarks, asks: true })).toEqual(["accept", "observe"]);
});

test("un día llenado después nunca entra en Aceptar todo", () => {
  const day = { status: "pending" as const, complete: true, usual: true, correction: null, filledLater: false };
  expect(canAcceptAll(day)).toBe(true);
  expect(canAcceptAll({ ...day, filledLater: true })).toBe(false);
});

test("revisado hasta el último día antes del primero abierto", () => {
  const days = (...statuses: ReviewStatus[]) =>
    statuses.map((status, i) => ({ date: `2027-01-0${i + 4}`, status }));
  expect(reviewedThrough(days("accepted", "absent", "pending", "accepted"))).toBe("2027-01-05");
  expect(reviewedThrough(days("pending", "accepted"))).toBeNull();
  expect(reviewedThrough(days("accepted", "justified"))).toBe("2027-01-05");
  expect(reviewedThrough([])).toBeNull();
});
