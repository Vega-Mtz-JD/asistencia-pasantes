import { migrateDatabase } from "@/db/migrate";
import { assertTestDatabase } from "../test-database";

export default () => migrateDatabase(assertTestDatabase(process.env.DATABASE_URL));
