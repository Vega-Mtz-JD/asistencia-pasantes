import { createWriteStream } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { parseArgs } from "node:util";
import {
  askConnection, askHidden, containerName, finished, gpg, main, postgres, Problem, removeContainer, requireTools,
} from "./terminal.mts";

const PROJECT = resolve(import.meta.dirname, "..");
const MIN_PASSWORD = 12;

await main(async () => {
  const { values } = parseArgs({ options: { carpeta: { type: "string" } } });
  const folder = resolve(values.carpeta ?? join(homedir(), "copias-asistencia"));
  const inside = relative(PROJECT, folder);
  if (!inside.startsWith("..") && !isAbsolute(inside))
    throw new Problem("Elige una carpeta fuera del proyecto: el repositorio es público.");
  await requireTools();

  const variables = await askConnection("Conexión de la base, la directa de Neon (no se muestra): ");
  const password = await askHidden("Contraseña para cifrar la copia (no se muestra): ");
  if (password.length < MIN_PASSWORD) throw new Problem(`Usa una contraseña de al menos ${MIN_PASSWORD} caracteres.`);
  if (password !== (await askHidden("Repite la contraseña: "))) throw new Problem("Las contraseñas no coinciden.");

  await mkdir(folder, { recursive: true, mode: 0o700 });
  // Hora de La Paz, como 2027-01-15-173005.
  const [day, time] = new Date(Date.now() - 4 * 3_600_000).toISOString().split("T");
  const file = join(folder, `asistencia-${day}-${time.slice(0, 8).replaceAll(":", "")}.dump.gpg`);
  const partial = `${file}.incompleta`;
  console.log("Copiando…");
  const name = containerName("copiando");
  try {
    const dump = postgres(name, variables, [
      "pg_dump", "--format=custom", "--no-owner", "--no-privileges",
      // Las sesiones abiertas son llaves de entrada: al restaurar, cada persona vuelve a ingresar.
      "--exclude-table-data=public.session",
    ], ["ignore", "pipe", "inherit"]);
    const lock = gpg(["--symmetric", "--cipher-algo", "AES256", "--compress-algo", "none"], password, "pipe");
    const [, saved] = await Promise.allSettled([
      pipeline(dump.stdout!, lock.stdin!),
      pipeline(lock.stdout!, createWriteStream(partial, { flags: "wx", mode: 0o600 })),
    ]);
    // Primero el archivo: si se llenó el disco, la copia también se corta y el motivo es este.
    if (saved.status === "rejected" || (await finished(lock)) !== 0)
      throw new Problem("No se pudo guardar la copia cifrada. Revisa el espacio y los permisos de la carpeta.");
    if ((await finished(dump)) !== 0) throw new Problem("No se pudo copiar la base. Revisa la conexión y tu internet.");
    await rename(partial, file);
  } finally {
    await rm(partial, { force: true });
    await removeContainer(name);
  }
  console.log(`Copia guardada en ${file}`);
  console.log("Sin la contraseña no se puede abrir: guárdala en un lugar distinto al de la copia.");
  console.log(`Comprueba que sirve: npm run copia:probar -- ${file}`);
});
