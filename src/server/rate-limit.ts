import { and, lt, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimit } from "@/db/schema";

const HOUR = 3_600_000;

/**
 * Cuenta un intento en una ventana fija que empieza con el primero.
 *
 * El contador de Better Auth reinicia la espera con cada intento permitido: con toda la
 * oficina en una misma IP, 30 ingresos tranquilos en 20 minutos bastaban para bloquearla.
 * `lastRequest` guarda aquí el inicio de la ventana.
 */
export async function consume(
  key: string,
  rule: { window: number; max: number },
  now = Date.now(),
): Promise<{ allowed: boolean; retryAfter: number | null }> {
  const length = rule.window * 1000;
  const expired = sql`${rateLimit.lastRequest} <= ${now - length}`;
  // Una sola sentencia: dos intentos a la vez no pueden leer el mismo número.
  const [row] = await db
    .insert(rateLimit)
    .values({ key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${expired} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning();
  if (row.count === 1)
    await db.delete(rateLimit).where(and(lt(rateLimit.lastRequest, now - HOUR), ne(rateLimit.key, key)));
  if (row.count <= rule.max) return { allowed: true, retryAfter: null };
  return { allowed: false, retryAfter: Math.max(1, Math.ceil((row.lastRequest + length - now) / 1000)) };
}
