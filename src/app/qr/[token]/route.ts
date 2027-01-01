import { startScan } from "@/server/qr";

/** Aquí llega la cámara. El QR vence pronto, así que se cambia enseguida por un escaneo. */
export async function GET(_request: Request, { params }: RouteContext<"/qr/[token]">) {
  const valid = await startScan((await params).token);
  return new Response(null, {
    status: 303,
    headers: { location: valid ? "/verificar" : "/verificar?vencido=1", "cache-control": "no-store" },
  });
}
