import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

function connect() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Falta DATABASE_URL.");
  const pool = new Pool({ connectionString, max: 5 });
  // Neon cierra las conexiones en reposo. Sin esto, ese corte tumbaría el proceso.
  pool.on("error", (error) => console.warn("Conexión en reposo cerrada:", error.message));
  return drizzle(pool, { schema });
}

export type Db = ReturnType<typeof connect>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Se conecta al primer uso, no al importar: así `next build` no necesita la base.
// En desarrollo se guarda en global para no abrir un grupo nuevo en cada recarga.
const store = globalThis as typeof globalThis & { __db?: Db };

export const db: Db = new Proxy({} as Db, {
  get(_, key) {
    const real = (store.__db ??= connect());
    const value = Reflect.get(real, key, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});
