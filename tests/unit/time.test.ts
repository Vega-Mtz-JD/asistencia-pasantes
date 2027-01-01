import { expect, test } from "vitest";
import { laPazDate, laPazHour, laPazTime } from "@/lib/time";

test("laPazHour da la hora de La Paz con decimales", () => {
  expect(laPazHour(new Date("2027-01-05T12:02:00Z"))).toBeCloseTo(8.033, 2);
  expect(laPazHour(new Date("2027-01-05T04:00:00Z"))).toBe(0);
});

test("laPazDate usa el día de La Paz, no el de UTC", () => {
  expect(laPazDate(new Date("2027-01-06T03:30:00Z"))).toBe("2027-01-05");
});

test("laPazTime da la hora como se muestra", () => {
  expect(laPazTime(new Date("2027-01-05T12:02:59Z"))).toBe("08:02");
  expect(laPazTime(new Date("2027-01-05T04:00:00Z"))).toBe("00:00");
});
