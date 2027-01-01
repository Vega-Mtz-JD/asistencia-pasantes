import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { askHidden, finished, gpg, main, output, Problem, requireTools, start } from "./terminal.mts";

const COUNTS = `select (select count(*) from interns), (select count(*) from workdays), (select count(*) from marks),
  coalesce((select to_char(max(marked_at) at time zone 'America/La_Paz', 'YYYY-MM-DD HH24:MI') from marks), 'ninguna')`;
const count = (value: string, one: string, many: string) => `${value} ${value === "1" ? one : many}`;

/** Restaura la copia en una base vacía que vive solo en memoria, sin red, y desaparece al terminar. */
await main(async () => {
  const [path] = process.argv.slice(2);
  if (!path) throw new Problem("Uso: npm run copia:probar -- archivo.dump.gpg");
  const file = resolve(path);
  if (!existsSync(file)) throw new Problem("No existe ese archivo.");
  await requireTools();
  const password = await askHidden("Contraseña de la copia (no se muestra): ");

  const name = `asistencia-copia-${randomBytes(4).toString("hex")}`;
  console.log("Restaurando en una base temporal…");
  try {
    const started = await output("docker", [
      "run", "--detach", "--rm", "--name", name, "--network", "none", "--tmpfs", "/var/lib/postgresql/data",
      "--env", "POSTGRES_HOST_AUTH_METHOD=trust", "postgres:17-alpine",
    ]);
    if (started === null) throw new Problem("No se pudo crear la base temporal.");
    // Por 127.0.0.1 responde recién cuando terminó de prepararse.
    for (let tries = 0; (await output("docker", ["exec", name, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"])) === null; tries++) {
      if (tries > 120) throw new Problem("La base temporal no arrancó.");
      await sleep(250);
    }
    const open = gpg(["--decrypt", file], password, "ignore");
    const restore = start("docker", [
      "exec", "-i", name, "pg_restore", "-U", "postgres", "-d", "postgres", "--no-owner", "--no-privileges", "--exit-on-error",
    ], { stdio: ["pipe", "ignore", "pipe"] });
    let detail = "";
    restore.stderr!.on("data", (data) => (detail += data));
    await pipeline(open.stdout!, restore.stdin!).catch(() => {});
    if ((await finished(open)) !== 0)
      throw new Problem("No se pudo abrir la copia: la contraseña no es esa o el archivo está dañado.");
    if ((await finished(restore)) !== 0) throw new Problem(`La copia se abrió, pero no se pudo restaurar.\n${detail}`);

    const row = await output("docker", ["exec", name, "psql", "-U", "postgres", "-At", "-c", COUNTS]);
    if (row === null) throw new Problem("La copia se restauró, pero no tiene las tablas del sistema.");
    const [interns, days, marks, last] = row.split("|");
    console.log(`La copia sirve: ${count(interns, "pasante", "pasantes")}, ${count(days, "día", "días")} y ${count(marks, "marca", "marcas")}.`);
    console.log(`Última marca: ${last}. Compárala con lo que muestra el sistema.`);
  } finally {
    await output("docker", ["rm", "--force", name]);
  }
});
