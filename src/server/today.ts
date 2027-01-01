import { and, asc, eq, exists, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { areas, holidays, interns, marks, schedules, user, workdays } from "@/db/schema";
import { laPazDate, laPazTime, weekdayOf } from "@/lib/time";
import { isValid } from "./attendance";
import { visibleTo } from "./scope";

/** Está, se fue, se lo espera, o hoy no le toca. */
export type TodayState = "in" | "out" | "waiting" | "off";
export type TodayPerson = {
  internId: string;
  name: string;
  areaName: string;
  state: TodayState;
  /** HH:MM: su primera llegada si está, su última salida si se fue. */
  at: string | null;
};

/** Cómo va el día de los pasantes que esa persona puede ver. */
export async function getTodayPanel(viewerId: string, now = new Date()): Promise<TodayPerson[]> {
  const today = laPazDate(now);
  const people = await db
    .select({
      internId: interns.userId, name: user.name, areaName: areas.name,
      expected: sql<boolean>`(
        ${interns.startDate} <= ${today} and (${interns.endDate} is null or ${interns.endDate} >= ${today})
        and ${exists(db.select({ one: sql`1` }).from(schedules)
          .where(and(eq(schedules.internId, interns.userId), eq(schedules.weekday, weekdayOf(today)))))}
        and not ${exists(db.select({ one: sql`1` }).from(holidays).where(eq(holidays.date, today)))}
      )`,
    })
    .from(interns)
    .innerJoin(user, eq(user.id, interns.userId))
    .innerJoin(areas, eq(areas.id, interns.areaId))
    .where(and(visibleTo(viewerId), user.active))
    .orderBy(asc(user.name), asc(user.id));
  if (!people.length) return [];

  const rows = await db
    .select({ internId: workdays.internId, kind: marks.kind, at: marks.markedAt })
    .from(marks)
    .innerJoin(workdays, eq(workdays.id, marks.workdayId))
    .where(and(inArray(workdays.internId, people.map((person) => person.internId)), eq(workdays.date, today), isValid))
    .orderBy(asc(marks.markedAt));
  const marksOf = Map.groupBy(rows, (row) => row.internId);
  return people.map(({ expected, ...person }) => {
    const own = marksOf.get(person.internId);
    if (!own) return { ...person, state: expected ? "waiting" : "off", at: null };
    const last = own.at(-1)!;
    return { ...person, state: last.kind, at: laPazTime((last.kind === "in" ? own[0] : last).at) };
  });
}
