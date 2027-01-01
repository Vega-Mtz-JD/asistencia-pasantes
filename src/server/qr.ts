import { cookies } from "next/headers";
import encodeQR from "qr";
import { readSigned, sign } from "./signed";

/** El QR cambia cada 30 segundos y sirve 60: una captura reenviada llega tarde. */
const QR_SECONDS = 60;
/** Tiempo para que el funcionario ingrese y verifique después de escanear. */
const SCAN_SECONDS = 10 * 60;
/** Una revisión abierta con el QR puede tomar más. Solo la ve un supervisor asignado. */
const REVIEW_SECONDS = 12 * 60 * 60;
const COOKIE = "escaneo";

export function createQr(internId: string, now = new Date()): { url: string; svg: string } {
  const url = `${process.env.BETTER_AUTH_URL}/qr/${sign("qr", internId, now)}`;
  return { url, svg: encodeQR(url, "svg", { ecc: "medium", border: 4 }) };
}

/** Cambia un QR vigente por un escaneo guardado en el navegador. Devuelve si servía. */
export async function startScan(token: string, now = new Date()): Promise<boolean> {
  const jar = await cookies();
  const internId = readSigned("qr", token, QR_SECONDS, now);
  if (!internId) {
    // Que no quede en pantalla el pasante anterior.
    jar.delete(COOKIE);
    return false;
  }
  jar.set(COOKIE, sign("scan", internId, now), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: REVIEW_SECONDS,
    secure: process.env.BETTER_AUTH_URL?.startsWith("https://"),
  });
  return true;
}

/** El pasante escaneado hace menos de 10 minutos, o null. */
export async function readScan(now = new Date()): Promise<string | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  return value ? readSigned("scan", value, SCAN_SECONDS, now) : null;
}

/** El último pasante escaneado, aunque ya no sirva para verificarlo. */
export async function readReviewed(now = new Date()): Promise<string | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  return value ? readSigned("scan", value, REVIEW_SECONDS, now) : null;
}

/** Adónde va quien acaba de ingresar. */
export const landing = async (): Promise<"/verificar" | "/inicio"> =>
  (await readScan()) ? "/verificar" : "/inicio";
