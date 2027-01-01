import { execFile, spawn } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, stat, truncate } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { sql } from "drizzle-orm";
import { Client } from "pg";
import { afterEach, beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { marks } from "@/db/schema";
import { mark } from "@/server/attendance";
import { saveArea, saveIntern } from "@/server/organization";
import { makeUser, resetDb } from "./helpers";

const PASSWORD = "clave larga de prueba";
const url = () => process.env.DATABASE_URL!;
let folder: string;

beforeEach(async () => {
  await resetDb();
  folder = await mkdtemp(join(tmpdir(), "copia-"));
});
afterEach(() => rm(folder, { recursive: true, force: true }));

/** Corre un comando como en la terminal, con lo que se escribiría en cada pregunta. */
function run(script: string, args: string[], answers: string[]): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve) => {
    const child = spawn("npx", ["tsx", `scripts/${script}`, ...args], { stdio: "pipe" });
    let output = "";
    child.stdout.on("data", (data) => (output += data));
    child.stderr.on("data", (data) => (output += data));
    child.on("close", (code) => resolve({ code, output }));
    child.stdin.on("error", () => {});
    child.stdin.end(answers.map((line) => `${line}\n`).join(""));
  });
}
const copy = (answers = [url(), PASSWORD, PASSWORD]) => run("copia.mts", ["--carpeta", folder], answers);

async function seed() {
  const admin = (await makeUser("admin")).id;
  const ana = (await makeUser("intern", { name: "Ana Secreta" })).id;
  const areaId = await saveArea(admin, { name: "Sistemas", floor: "2" });
  await saveIntern(admin, {
    userId: ana, areaId, career: "x", startDate: "2027-01-04", toleranceMinutes: 15,
    schedule: [{ weekday: 1, startTime: "08:00", endTime: "12:00" }],
  });
  for (const [kind, at] of [["in", "08"], ["out", "12"]] as const)
    await mark(ana, { kind, requestId: crypto.randomUUID(), position: null, ip: null, deviceId: "x" },
      new Date(`2027-01-04T${at}:00:00-04:00`));
  expect(await db.$count(marks)).toBe(2);
}

test("copia cifrada que se restaura con los mismos números", async () => {
  await seed();
  const { code, output } = await copy();
  expect(output).not.toContain(new URL(url()).password + "@");
  expect(output).not.toContain(PASSWORD);
  expect(code, output).toBe(0);
  const files = await readdir(folder);
  expect(files).toEqual([expect.stringMatching(/^asistencia-\d{4}-\d\d-\d\d-\d{6}\.dump\.gpg$/)]);
  const file = join(folder, files[0]);
  expect((await stat(file)).mode & 0o777).toBe(0o600);
  expect((await readFile(file)).includes("Ana Secreta")).toBe(false);

  const good = await run("copia-probar.mts", [file], [PASSWORD]);
  expect(good.code, good.output).toBe(0);
  expect(good.output).toContain("1 pasante, 1 día y 2 marcas");

  const wrong = await run("copia-probar.mts", [file], ["otra clave cualquiera"]);
  expect(wrong.code).toBe(1);
  expect(wrong.output).toContain("No se pudo abrir la copia");

  await truncate(file, (await stat(file)).size - 200);
  const broken = await run("copia-probar.mts", [file], [PASSWORD]);
  expect(broken.code).toBe(1);
  expect(broken.output).toContain("No se pudo abrir la copia");
}, 90_000);

test.each([
  ["una base que no responde", () => ["postgres://asistencia:secreta@127.0.0.1:1/x", PASSWORD, PASSWORD], "No se pudo copiar la base"],
  ["una conexión mal escrita", () => ["hola:secreta", PASSWORD, PASSWORD], "no parece una conexión"],
  ["la conexión -pooler", () => ["postgres://u:secreta@ep-a-pooler.neon.tech/x", PASSWORD, PASSWORD], "sin -pooler"],
  ["contraseñas distintas", () => [url(), PASSWORD, "otra"], "no coinciden"],
  ["una contraseña corta", () => [url(), "corta", "corta"], "al menos 12"],
])("con %s avisa y no deja ningún archivo", async (_, answers, message) => {
  const { code, output } = await copy(answers());
  expect(code).toBe(1);
  expect(output).toContain(message);
  expect(output).not.toContain("secreta");
  expect(await readdir(folder)).toEqual([]);
}, 60_000);

test("Docker no guarda en disco lo que se copia", async () => {
  await seed();
  // Un candado demora la copia lo suficiente para mirar el contenedor.
  const held = new Client({ connectionString: url() });
  await held.connect();
  await held.query("begin; lock table marks in access exclusive mode");
  const copying = copy();
  const docker = async (...args: string[]) => (await promisify(execFile)("docker", args)).stdout.trim();
  try {
    await expect.poll(() => docker("ps", "--quiet", "--filter", "name=asistencia-copiando"), { timeout: 20_000 }).not.toBe("");
    const id = await docker("ps", "--quiet", "--filter", "name=asistencia-copiando");
    expect(await docker("inspect", "--format", "{{.HostConfig.LogConfig.Type}}", id)).toBe("none");
  } finally {
    await held.end();
  }
  expect((await copying).code).toBe(0);
}, 60_000);

test("restaura en una base vacía, y nunca encima de otra con datos", async () => {
  await seed();
  expect((await copy()).code).toBe(0);
  const file = join(folder, (await readdir(folder))[0]);
  const full = await run("copia-restaurar.mts", [file], [url(), PASSWORD]);
  expect(full.code).toBe(1);
  expect(full.output).toContain("no está vacía");

  const name = `${new URL(url()).pathname.slice(1).replace(/_test$/, "")}_vacia_test`;
  const target = Object.assign(new URL(url()), { pathname: `/${name}` }).href;
  await db.execute(sql.raw(`drop database if exists ${name}`));
  await db.execute(sql.raw(`create database ${name}`));
  try {
    const wrong = await run("copia-restaurar.mts", [file], [target, "otra clave cualquiera"]);
    expect(wrong.output).toContain("No se pudo abrir la copia");
    const good = await run("copia-restaurar.mts", [file], [target, PASSWORD]);
    expect(good.code, good.output).toBe(0);
    expect(good.output).toContain("1 pasante, 1 día y 2 marcas");
  } finally {
    await db.execute(sql.raw(`drop database ${name}`));
  }
}, 90_000);

test.each(["copia.mts", "copia-probar.mts", "copia-restaurar.mts", "piloto.mts"])(
  "%s no repite una conexión escrita como argumento", async (script) => {
    const { code, output } = await run(script, ["--conexion=postgres://u:secreta@x/y"], []);
    expect(code).toBe(1);
    expect(output).not.toContain("secreta");
  });

test("el resumen de una base que no responde lo dice en una línea", async () => {
  const { code, output } = await run("piloto.mts", ["2026-12-01", "2026-12-31", "--publicado"],
    ["postgres://u:secreta@127.0.0.1:1/x"]);
  expect(code).toBe(1);
  expect(output).toContain("No se pudo leer la base");
  expect(output).not.toMatch(/secreta|at .*\.ts/);
});

test("no guarda copias dentro del proyecto", async () => {
  const { code, output } = await run("copia.mts", ["--carpeta", "docs"], []);
  expect(code).toBe(1);
  expect(output).toContain("fuera del proyecto");
});
