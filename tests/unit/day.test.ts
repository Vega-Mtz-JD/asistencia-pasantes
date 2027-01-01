import { expect, test } from "vitest";
import { allowedDecisions, reviewedThrough, type ReviewStatus } from "@/lib/day";

test.each<[ReviewStatus, boolean, string[]]>([
  ["pending", true, ["accept", "observe"]],
  ["pending", false, ["absent", "justify", "observe"]],
  ["observed", true, ["accept", "absent", "justify"]],
  ["observed", false, ["absent", "justify"]],
  ["answered", true, ["accept", "absent", "justify"]],
  ["answered", false, ["absent", "justify"]],
  ["accepted", true, ["reopen"]],
  ["absent", false, ["reopen"]],
  ["justified", true, ["reopen"]],
])("%s con marcas=%s permite %j", (status, hasMarks, expected) => {
  expect(allowedDecisions(status, { hasMarks })).toEqual(expected);
});

test("revisado hasta el último día antes del primero abierto", () => {
  const days = (...statuses: ReviewStatus[]) =>
    statuses.map((status, i) => ({ date: `2027-01-0${i + 4}`, status }));
  expect(reviewedThrough(days("accepted", "absent", "pending", "accepted"))).toBe("2027-01-05");
  expect(reviewedThrough(days("pending", "accepted"))).toBeNull();
  expect(reviewedThrough(days("accepted", "justified"))).toBe("2027-01-05");
  expect(reviewedThrough([])).toBeNull();
});
