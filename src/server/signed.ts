import { createHmac, timingSafeEqual } from "node:crypto";

/** Firma corta: 132 bits bastan para algo que vence en minutos y dejan el QR fácil de leer. */
function signature(purpose: string, body: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("Falta BETTER_AUTH_SECRET.");
  return createHmac("sha256", secret).update(`${purpose}:${body}`).digest("base64url").slice(0, 22);
}

const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

/** Texto `valor.hora.firma`. Se puede leer, pero no alterar ni usar para otro propósito. */
export function sign(purpose: string, value: string, now: Date): string {
  const body = `${value}.${seconds(now).toString(36)}`;
  return `${body}.${signature(purpose, body)}`;
}

/** El valor firmado, o null si la firma no coincide o ya venció. */
export function readSigned(
  purpose: string,
  token: string,
  maxAgeSeconds: number,
  now: Date,
): string | null {
  const [, body, value, stamp, given] = /^((.+)\.([0-9a-z]+))\.([\w-]+)$/.exec(token) ?? [];
  if (!body) return null;
  const expected = Buffer.from(signature(purpose, body));
  const received = Buffer.from(given);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  const age = seconds(now) - parseInt(stamp, 36);
  // Dos servidores pueden diferir por un instante.
  return age >= -5 && age <= maxAgeSeconds ? value : null;
}
