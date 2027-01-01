import "./env.mts";
import { migrateDatabase } from "@/db/migrate";

const url = process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL.");
await migrateDatabase(url);
console.log("Migraciones aplicadas.");
