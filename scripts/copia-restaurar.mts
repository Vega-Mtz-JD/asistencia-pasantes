import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { parseArgs } from "node:util";
import {
  askConnection, askHidden, containerName, COUNTS, describeCounts, finished, gpg, main, postgres, Problem,
  removeContainer, requireTools,
} from "./terminal.mts";

const TABLES = "select count(*) from pg_tables where schemaname not in ('pg_catalog', 'information_schema')";

/** Recupera una copia en una base vacía. Entra completa o no entra nada. */
await main(async () => {
  const [path] = parseArgs({ allowPositionals: true }).positionals;
  if (!path) throw new Problem("Uso: npm run copia:restaurar -- archivo.dump.gpg");
  const file = resolve(path);
  if (!existsSync(file)) throw new Problem("No existe ese archivo.");
  await requireTools();
  const variables = await askConnection("Conexión de la base nueva y vacía, la directa de Neon (no se muestra): ");

  const name = containerName("restaurando");
  async function query(sql: string): Promise<string> {
    const child = postgres(name, variables, ["psql", "-At", "-c", sql], ["ignore", "pipe", "inherit"]);
    let text = "";
    child.stdout!.on("data", (data) => (text += data));
    if ((await finished(child)) !== 0) throw new Problem("No se pudo leer la base. Revisa la conexión y tu internet.");
    return text.trim();
  }
  try {
    if ((await query(TABLES)) !== "0") throw new Problem("Esa base no está vacía. No se cambió nada.");
    const password = await askHidden("Contraseña de la copia (no se muestra): ");
    // Se lee entera antes de empezar: gpg recién sabe al final si el archivo está dañado.
    const check = gpg(["--decrypt", file], password, "ignore");
    check.stdout!.resume();
    if ((await finished(check)) !== 0)
      throw new Problem("No se pudo abrir la copia: la contraseña no es esa o el archivo está dañado.");

    console.log("Restaurando…");
    const open = gpg(["--decrypt", file], password, "ignore");
    const restore = postgres(name, variables, [
      "pg_restore", `--dbname=${variables.PGDATABASE}`, "--no-owner", "--no-privileges", "--single-transaction",
    ], ["pipe", "ignore", "inherit"]);
    await pipeline(open.stdout!, restore.stdin!).catch(() => {});
    if ((await finished(restore)) !== 0) throw new Problem("No se pudo restaurar. La base quedó como estaba.");
    console.log(`Restaurado: ${describeCounts(await query(COUNTS))}`);
  } finally {
    await removeContainer(name);
  }
});
