import { sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import type { Role } from "@/lib/roles";
import { assertTestDatabase } from "../test-database";

/** Vacía las tablas de datos. Nunca corre fuera de una base de pruebas. */
export async function resetDb(): Promise<void> {
  assertTestDatabase(process.env.DATABASE_URL);
  await db.execute(
    sql`truncate "user", areas, office, holidays, verification, rate_limit, audit_logs cascade`,
  );
}

let count = 0;

export async function makeUser(role: Role, overrides: Partial<typeof user.$inferInsert> = {}) {
  count += 1;
  const [row] = await db
    .insert(user)
    .values({ name: `Persona ${count}`, email: `persona${count}@ejemplo.test`, role, ...overrides })
    .returning();
  return row;
}
