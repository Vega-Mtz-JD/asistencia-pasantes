import { and, asc, eq, inArray, isNull, lt, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { interns, marks, user, workdays } from "@/db/schema";
import { ALERT_KINDS, alertsOf, type Alert } from "@/lib/alert";
import { laPazDate } from "@/lib/time";
import { isValid } from "./attendance";
import { isOpen, readDays } from "./reports";
import { visibleTo } from "./scope";
import { ensureAll } from "./workdays";

/** A quién conviene mirar, primero lo más importante. Solo para quien puede actuar. */
export async function listAlerts(
  viewerId: string,
  now = new Date(),
): Promise<{ internId: string; name: string; alerts: Alert[] }[]> {
  const people = await db
    .select({ internId: interns.userId, name: user.name })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .where(visibleTo(viewerId, ["admin", "supervisor"]))
    .orderBy(asc(user.name), asc(user.id));
  if (!people.length) return [];
  const names = new Map(people.map((person) => [person.internId, person.name]));
  const ids = [...names.keys()];
  await ensureAll(ids, now);

  const today = laPazDate(now);
  const open = and(inArray(workdays.internId, ids), lt(workdays.date, today), isOpen);
  const [days, far, shared] = await Promise.all([readDays(open), farDays(), sharedDays()]);

  function farDays() {
    return db
      .selectDistinct({ id: marks.workdayId })
      .from(marks)
      .innerJoin(workdays, eq(workdays.id, marks.workdayId))
      .where(and(open, isValid, eq(marks.location, "far")));
  }
  function sharedDays() {
    const [otherMark, otherDay] = [alias(marks, "other_mark"), alias(workdays, "other_day")];
    return db
      .selectDistinct({ id: marks.workdayId, internId: otherDay.internId })
      .from(marks)
      .innerJoin(workdays, eq(workdays.id, marks.workdayId))
      .innerJoin(otherDay, and(eq(otherDay.date, workdays.date), ne(otherDay.internId, workdays.internId)))
      .innerJoin(otherMark, and(eq(otherMark.workdayId, otherDay.id), eq(otherMark.deviceId, marks.deviceId)))
      .where(and(open, isValid, isNull(otherMark.voidedBy)));
  }

  const isFar = new Set(far.map((day) => day.id));
  const sharedOf = Map.groupBy(shared, (row) => row.id);
  /** Sin revelar el nombre de alguien que a esta persona no le toca. */
  const nameOf = (internId: string) => names.get(internId) ?? "otro pasante";
  const daysOf = Map.groupBy(days, (day) => day.internId);
  const rank = (alerts: Alert[]) => ALERT_KINDS.indexOf(alerts[0].kind);

  return people
    .map((person) => ({
      ...person,
      alerts: alertsOf((daysOf.get(person.internId) ?? []).map((day) => ({
        ...day, far: isFar.has(day.id),
        sharedWith: [...new Set((sharedOf.get(day.id) ?? []).map((row) => nameOf(row.internId)))].sort(),
      })), today),
    }))
    .filter((person) => person.alerts.length > 0)
    .sort((a, b) => rank(a.alerts) - rank(b.alerts));
}
