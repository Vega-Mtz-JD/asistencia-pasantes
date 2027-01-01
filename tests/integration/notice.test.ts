import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { needsNotice, seenNotice } from "@/server/notice";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

test("se muestra hasta que la persona lo lee, y solo cambia el suyo", async () => {
  const [ana, luis] = [(await makeUser("intern")).id, (await makeUser("intern")).id];
  expect(await needsNotice(ana)).toBe(true);
  await seenNotice(ana);
  expect(await needsNotice(ana)).toBe(false);
  expect(await needsNotice(luis)).toBe(true);
});

test("repetirlo conserva la primera fecha y queda una sola vez en el historial", async () => {
  const ana = (await makeUser("intern")).id;
  const [first, later] = [new Date("2027-01-04T12:00:00Z"), new Date("2027-01-05T12:00:00Z")];
  await Promise.all([seenNotice(ana, first), seenNotice(ana, first)]);
  await seenNotice(ana, later);
  const logs = await db.select().from(auditLogs).where(eq(auditLogs.action, "notice.seen"));
  expect(logs).toMatchObject([{ actorId: ana, entityId: ana, after: { at: first.toISOString() } }]);
});
