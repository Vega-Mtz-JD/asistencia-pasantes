/** Dice que el servidor está encendido. No consulta la base, para no despertarla. */
export function GET() {
  return Response.json({ ok: true });
}
