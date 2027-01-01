import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

/** Un problema esperado: se muestra sin el detalle técnico. */
export class Problem extends Error {}

let piped: AsyncIterator<string> | undefined;

/** Pregunta algo sin mostrar lo que se escribe. */
export async function askHidden(question: string): Promise<string> {
  if (!process.stdin.isTTY) {
    process.stdout.write(question);
    piped ??= createInterface({ input: process.stdin })[Symbol.asyncIterator]();
    const { value, done } = await piped.next();
    process.stdout.write("\n");
    return done ? "" : value.trim();
  }
  const silent = new Writable({ write: (_chunk, _encoding, next) => next() });
  // Primero deja de mostrarse lo que se escribe; recién entonces se pregunta.
  const line = createInterface({ input: process.stdin, output: silent, terminal: true });
  process.stdout.write(question);
  return new Promise((resolve) => {
    line.on("SIGINT", () => {
      process.stdout.write("\n");
      process.exit(130);
    });
    line.question("", (answer) => {
      line.close();
      process.stdout.write("\n");
      resolve(answer.trim());
    });
  });
}

/** Revisa que sea una conexión de PostgreSQL. Nunca repite lo que se escribió. */
export function readConnection(text: string): URL {
  const url = URL.canParse(text) ? new URL(text) : null;
  if (!url || !/^postgres(ql)?:$/.test(url.protocol) || !url.hostname || url.pathname.length < 2)
    throw new Problem("Eso no parece una conexión. Debe empezar con postgresql:// y copiarse completa.");
  return url;
}

/** La conexión en variables de entorno: como argumento, cualquiera la vería en la lista de procesos. */
export function variablesOf(url: URL): Record<string, string> {
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGSSLMODE: url.searchParams.get("sslmode") ?? (local ? "prefer" : "require"),
    PGCONNECT_TIMEOUT: "15",
  };
}

/** Pregunta por la conexión directa de Neon: la otra no sirve para copiar ni restaurar. */
export async function askConnection(question: string): Promise<Record<string, string>> {
  const url = readConnection(await askHidden(question));
  if (url.hostname.includes("-pooler")) throw new Problem("Usa la conexión directa de Neon, sin -pooler.");
  return variablesOf(url);
}

/** Corre un programa de PostgreSQL 17 desde Docker contra esa base. */
export function postgres(
  name: string, variables: Record<string, string>, command: string[], stdio: SpawnOptions["stdio"],
): ChildProcess {
  return start("docker", [
    // Sin registro: Docker guardaría en disco, sin cifrar, todo lo que sale.
    "run", "--rm", "--interactive", "--name", name, "--log-driver", "none", "--network", "host",
    ...Object.keys(variables).flatMap((key) => ["--env", key]), "postgres:17-alpine", ...command,
  ], { stdio, env: { ...process.env, ...variables } });
}
export const containerName = (what: string) => `asistencia-${what}-${randomBytes(4).toString("hex")}`;
export const removeContainer = (name: string) => output("docker", ["rm", "--force", name]);

const exits = new WeakMap<ChildProcess, Promise<number>>();

/** Arranca un programa y anota cómo termina, aunque ni siquiera exista. */
export function start(command: string, args: string[], options: SpawnOptions): ChildProcess {
  const child = spawn(command, args, options);
  exits.set(child, new Promise((resolve) => {
    child.on("error", () => resolve(-1));
    child.on("close", (code) => resolve(code ?? -1));
  }));
  // Si el que lee termina antes, lo que importa es su código, no la tubería rota.
  child.stdin?.on("error", () => {});
  return child;
}
export const finished = (child: ChildProcess) => exits.get(child)!;

/** Corre un programa y devuelve lo que escribió, o null si falló. */
export async function output(command: string, args: string[]): Promise<string | null> {
  const child = start(command, args, { stdio: ["ignore", "pipe", "ignore"] });
  let text = "";
  child.stdout!.on("data", (data) => (text += data));
  return (await finished(child)) === 0 ? text.trim() : null;
}

/** gpg con la contraseña por un canal aparte: no aparece en la lista de procesos. */
export function gpg(args: string[], password: string, stdin: "pipe" | "ignore"): ChildProcess {
  const child = start("gpg", [
    "--batch", "--quiet", "--no-symkey-cache", "--pinentry-mode", "loopback", "--passphrase-fd", "3", ...args,
  ], { stdio: [stdin, "pipe", "ignore", "pipe"] });
  const channel = child.stdio[3] as Writable;
  channel.on("error", () => {});
  channel.end(`${password}\n`);
  return child;
}

export async function requireTools(): Promise<void> {
  if ((await output("docker", ["info"])) === null)
    throw new Problem("Docker está apagado. Enciéndelo con: sudo systemctl start docker");
  if ((await output("gpg", ["--version"])) === null) throw new Problem("Falta el programa gpg.");
}

export const COUNTS = `select (select count(*) from interns), (select count(*) from workdays), (select count(*) from marks),
  coalesce((select to_char(max(marked_at) at time zone 'America/La_Paz', 'YYYY-MM-DD HH24:MI') from marks), 'ninguna')`;

/** La fila de COUNTS, en palabras. */
export function describeCounts(row: string): string {
  const count = (value: string, one: string, many: string) => `${value} ${value === "1" ? one : many}`;
  const [interns, days, marks, last] = row.trim().split("|");
  return `${count(interns, "pasante", "pasantes")}, ${count(days, "día", "días")} y ${count(marks, "marca", "marcas")}.
Última marca: ${last}.`;
}

/** Corre el comando y muestra los problemas esperados en una línea. */
export async function main(work: () => Promise<void>): Promise<never> {
  // Con Ctrl + C terminan los programas de abajo, y aquí se alcanza a limpiar.
  let cancelled = false;
  process.on("SIGINT", () => (cancelled = true));
  try {
    await work();
    process.exit(0);
  } catch (error) {
    // Ese error repite lo escrito, que podría ser una conexión.
    const badOption = String((error as { code?: unknown }).code).startsWith("ERR_PARSE_ARGS");
    console.error(cancelled ? "Cancelado." : badOption ? "No entendí esas opciones. Las conexiones y contraseñas se escriben cuando las pida."
      : error instanceof Problem ? error.message : error);
    process.exit(1);
  }
}
