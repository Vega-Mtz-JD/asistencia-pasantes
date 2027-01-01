import type { TestProject } from "vitest/node";
import { migrateDatabase } from "@/db/migrate";
import { assertTestDatabase } from "../test-database";

export default async function setup(project: TestProject) {
  await migrateDatabase(assertTestDatabase(project.config.env.DATABASE_URL));
}
