import "./env.mts";
import { parseArgs } from "node:util";
import { readRange } from "@/lib/range";
import { formatDay, laPazDate } from "@/lib/time";
import { askHidden, main, Problem, readConnection } from "./terminal.mts";

await main(async () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true, options: { publicado: { type: "boolean" } },
  });
  const [from, to] = positionals;
  if (!from || !to) throw new Problem("Uso: npm run piloto -- 2027-01-11 2027-01-22 [--publicado]");
  const range = readRange(from, to, laPazDate(new Date()));
  if (range.error) throw new Problem(range.error);
  if (values.publicado)
    process.env.DATABASE_URL = readConnection(await askHidden("Conexión de la base publicada (no se muestra): ")).href;

  // Después de elegir la base.
  const { describePilot, pilotSummary } = await import("@/server/pilot");
  console.log(`Del ${formatDay(range.from)} al ${formatDay(range.to)}${values.publicado ? "" : ", en la base de tu computadora"}\n`);
  const summary = await pilotSummary(range).catch(() => {
    throw new Problem("No se pudo leer la base. Revisa la conexión y tu internet.");
  });
  console.log(describePilot(summary));
});
