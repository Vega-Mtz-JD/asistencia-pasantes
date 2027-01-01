import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";

/** Un problema esperado: se muestra sin el detalle técnico. */
export class Problem extends Error {}

let piped: AsyncIterator<string> | undefined;

/** Pregunta algo sin mostrar lo que se escribe. */
export async function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  if (!process.stdin.isTTY) {
    piped ??= createInterface({ input: process.stdin })[Symbol.asyncIterator]();
    const { value, done } = await piped.next();
    process.stdout.write("\n");
    return done ? "" : value.trim();
  }
  const silent = new Writable({ write: (_chunk, _encoding, next) => next() });
  const line = createInterface({ input: process.stdin, output: silent, terminal: true });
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

/** Corre el comando y muestra los problemas esperados en una línea. */
export async function main(work: () => Promise<void>): Promise<never> {
  // Con Ctrl + C terminan los programas de abajo, y aquí se alcanza a limpiar.
  process.on("SIGINT", () => {});
  try {
    await work();
    process.exit(0);
  } catch (error) {
    console.error(error instanceof Problem ? error.message : error);
    process.exit(1);
  }
}
