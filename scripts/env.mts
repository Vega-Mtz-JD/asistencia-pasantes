import { existsSync } from "node:fs";

// Next.js lee .env.local solo; los comandos de consola necesitan cargarlo.
if (!process.env.DATABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
