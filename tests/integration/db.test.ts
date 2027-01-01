import { sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { db } from "@/db";

test("si la base corta una conexión en reposo, el servidor sigue y se reconecta", async () => {
  const crashes: unknown[] = [];
  const note = (error: unknown) => crashes.push(error);
  process.prependListener("uncaughtException", note);
  const { rows } = await db.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`);
  const { Client } = await import("pg");
  const other = new Client({ connectionString: process.env.DATABASE_URL });
  await other.connect();
  await other.query("select pg_terminate_backend($1)", [rows[0].pid]);
  await other.end();
  await new Promise((resolve) => setTimeout(resolve, 200));
  process.removeListener("uncaughtException", note);
  expect(crashes).toEqual([]);
  expect((await db.execute(sql`select 1 as ok`)).rows).toEqual([{ ok: 1 }]);
});
