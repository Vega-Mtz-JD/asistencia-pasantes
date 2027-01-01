import { cookies } from "next/headers";
import { z } from "zod";
import { loadHome, showMark } from "@/app/inicio/home-state";
import { run } from "@/server/action";
import { mark } from "@/server/attendance";
import { checkAccess, getSessionUser } from "@/server/guard";
import { clientIp } from "@/server/request-info";

async function currentIntern() {
  const user = await getSessionUser();
  return checkAccess(user, ["intern"]) === "ok" ? user : null;
}

const denied = () => new Response(null, { status: 401 });

/** Identifica el navegador, para notar si varios pasantes marcan desde uno mismo. */
async function deviceId(): Promise<string> {
  const jar = await cookies();
  const known = z.uuid().safeParse(jar.get("dispositivo")?.value);
  const id = known.data ?? crypto.randomUUID();
  jar.set("dispositivo", id, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 365 * 24 * 3600,
    secure: process.env.BETTER_AUTH_URL?.startsWith("https://"),
  });
  return id;
}

/** El día de hoy del pasante. */
export async function GET() {
  const user = await currentIntern();
  return user ? Response.json(await loadHome(user.id)) : denied();
}

/**
 * Registra una marca. Es una ruta y no una acción de servidor porque las acciones
 * hacen cola y cambian de nombre en cada publicación, y marcar no puede depender de eso.
 */
export async function POST(request: Request) {
  // Otro sitio no puede enviar JSON aquí sin permiso del navegador.
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const user = await currentIntern();
  if (!user) return denied();

  const body = z.looseObject({}).safeParse(await request.json().catch(() => null));
  if (!body.success) return new Response(null, { status: 400 });
  const { kind, requestId, position } = body.data as Record<string, never>;
  const device = await deviceId();
  const result = await run(async () =>
    showMark(await mark(user.id, {
      kind, requestId, position, ip: clientIp(request.headers), deviceId: device,
    })),
  );
  return Response.json({ result, home: await loadHome(user.id) });
}
