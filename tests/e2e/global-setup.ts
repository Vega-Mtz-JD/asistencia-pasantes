import { migrateDatabase } from "@/db/migrate";
import { assertTestDatabase } from "../test-database";

export default function globalSetup() {
  return migrateDatabase(assertTestDatabase(process.env.DATABASE_URL));
}
