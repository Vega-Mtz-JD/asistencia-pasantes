import { eq } from "drizzle-orm";
import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { auditLogs, session, user } from "@/db/schema";
import { createAccount } from "@/server/accounts";
import { auth } from "@/server/auth";
import { resetDb } from "./helpers";

beforeEach(resetDb);

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  auth.handler(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000", ...headers },
      body: JSON.stringify(body),
    }),
  );

const signIn = (email: string, password: string) => post("/sign-in/email", { email, password });
const makeAna = () =>
  createAccount(null, { name: "Ana", email: "ana@ejemplo.test", role: "intern" });

test("ingresa con la clave temporal", async () => {
  const { userId, temporaryPassword } = await makeAna();
  const response = await signIn("ana@ejemplo.test", temporaryPassword);
  expect(response.status).toBe(200);
  expect(response.headers.get("set-cookie")).toContain("session_token");
  expect(await db.select().from(session)).toMatchObject([{ userId }]);
});

test("rechaza una clave equivocada", async () => {
  await makeAna();
  expect((await signIn("ana@ejemplo.test", "no-es-la-clave")).status).toBe(401);
});

test("la clave temporal es larga y no usa letras que se confunden", async () => {
  const { temporaryPassword } = await makeAna();
  expect(temporaryPassword).toMatch(/^[A-HJ-NP-Za-km-z2-9]{14}$/);
});

test("acepta el correo con mayúsculas y espacios", async () => {
  const { temporaryPassword } = await makeAna();
  expect((await signIn("  Ana@EJEMPLO.test ", temporaryPassword)).status).toBe(200);
});

test("rechaza un correo repetido con otras mayúsculas", async () => {
  await makeAna();
  await expect(
    createAccount(null, { name: "Otra", email: " ANA@ejemplo.test", role: "staff" }),
  ).rejects.toThrow("Ya existe una cuenta con ese correo.");
  expect(await db.select().from(user)).toHaveLength(1);
});

test.each([
  [{ name: " ", email: "b@ejemplo.test" }, "Escribe el nombre."],
  [{ name: "Beto", email: "no-es-correo" }, "Escribe un correo válido."],
])("rechaza datos incompletos: %o", async (data, message) => {
  await expect(createAccount(null, { ...data, role: "intern" })).rejects.toThrow(message);
});

test("no permite registrarse", async () => {
  const response = await post("/sign-up/email", {
    name: "Intruso", email: "x@ejemplo.test", password: "una-clave-larga", role: "admin",
  });
  expect(response.ok).toBe(false);
  expect(await db.select().from(user)).toHaveLength(0);
});

test("una cuenta inactiva no crea sesión y recibe el mismo error que una clave mala", async () => {
  const { userId, temporaryPassword } = await makeAna();
  await db.update(user).set({ active: false }).where(eq(user.id, userId));
  expect((await signIn("ana@ejemplo.test", temporaryPassword)).status).toBe(401);
  expect(await db.select().from(session)).toHaveLength(0);
});

test("nadie cambia su nombre ni su rol por la API", async () => {
  const { userId, temporaryPassword } = await makeAna();
  const cookie = (await signIn("ana@ejemplo.test", temporaryPassword)).headers.get("set-cookie")!;
  const response = await post("/update-user", { name: "Jefa", role: "admin" }, { cookie });
  expect(response.ok).toBe(false);
  expect(await db.select().from(user).where(eq(user.id, userId))).toMatchObject([
    { name: "Ana", role: "intern" },
  ]);
});

test("30 ingresos por minuto desde la misma red funcionan y el 31 espera", async () => {
  const { temporaryPassword } = await makeAna();
  for (let i = 1; i <= 30; i++)
    expect((await signIn("ana@ejemplo.test", temporaryPassword)).status, `ingreso ${i}`).toBe(200);
  expect((await signIn("ana@ejemplo.test", temporaryPassword)).status).toBe(429);
}, 20_000);

test("el historial guarda la creación sin la clave", async () => {
  const { userId, temporaryPassword } = await makeAna();
  const logs = await db.select().from(auditLogs);
  expect(logs).toMatchObject([
    { action: "account.create", entity: "user", entityId: userId, actorId: null,
      after: { name: "Ana", email: "ana@ejemplo.test", role: "intern" } },
  ]);
  expect(JSON.stringify(logs)).not.toContain(temporaryPassword);
});
