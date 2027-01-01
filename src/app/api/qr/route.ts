import { checkAccess, getSessionUser } from "@/server/guard";
import { createQr } from "@/server/qr";

/** El QR del pasante que tiene la sesión abierta. */
export async function GET() {
  const user = await getSessionUser();
  if (checkAccess(user, ["intern"]) !== "ok") return new Response(null, { status: 401 });
  return Response.json({ svg: createQr(user!.id).svg }, { headers: { "cache-control": "no-store" } });
}
