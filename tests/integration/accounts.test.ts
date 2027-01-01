import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { db } from "@/db";
import { auditLogs, session, user } from "@/db/schema";
import type { Role } from "@/lib/roles";
import { createAccount, listAccounts, resetPassword, setAccountActive } from "@/server/accounts";
import { auth } from "@/server/auth";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

const make = (role: Role, name: string) =>
  createAccount(null, { name, email: `${name.toLowerCase()}@ejemplo.test`, role });
const signIn = (email: string, password: string) =>
  auth.api.signInEmail({ body: { email, password } });
const find = async (id: string) => (await db.select().from(user).where(eq(user.id, id)))[0];
const actions = async () => (await db.select().from(auditLogs)).map((log) => log.action);

describe("desactivar", () => {
  test("borra las sesiones de la cuenta y de nadie más", async () => {
    const admin = await make("admin", "Jefa");
    const ana = await make("intern", "Ana");
    await signIn("ana@ejemplo.test", ana.temporaryPassword);
    await signIn("jefa@ejemplo.test", admin.temporaryPassword);
    await setAccountActive(admin.userId, ana.userId, false);
    expect((await find(ana.userId)).active).toBe(false);
    expect(await db.select().from(session)).toMatchObject([{ userId: admin.userId }]);
  });

  test("se puede volver a activar y todo queda en el historial", async () => {
    const admin = await makeUser("admin");
    const ana = await makeUser("intern");
    await setAccountActive(admin.id, ana.id, false);
    await setAccountActive(admin.id, ana.id, true);
    expect((await find(ana.id)).active).toBe(true);
    expect(await actions()).toEqual(["account.deactivate", "account.activate"]);
  });

  test("repetir la acción no agrega otro registro", async () => {
    const admin = await makeUser("admin");
    const ana = await makeUser("intern");
    await setAccountActive(admin.id, ana.id, true);
    expect(await actions()).toEqual([]);
  });

  test("nadie puede desactivarse a sí mismo", async () => {
    const admin = await makeUser("admin");
    await makeUser("admin");
    await expect(setAccountActive(admin.id, admin.id, false)).rejects.toThrow(
      "No puedes desactivar tu propia cuenta.",
    );
  });

  test("siempre queda un administrador, aunque dos se desactiven a la vez", async () => {
    const [a, b] = [await makeUser("admin"), await makeUser("admin")];
    const results = await Promise.allSettled([
      setAccountActive(a.id, b.id, false),
      setAccountActive(b.id, a.id, false),
    ]);
    const failed = results.filter((result) => result.status === "rejected");
    expect(failed).toHaveLength(1);
    expect(failed[0].reason.message).toBe("Debe quedar al menos un administrador activo.");
  });

  test("avisa si la cuenta no existe", async () => {
    const admin = await makeUser("admin");
    await expect(setAccountActive(admin.id, "nadie", false)).rejects.toThrow(
      "Esa cuenta ya no existe.",
    );
  });
});

describe("restablecer contraseña", () => {
  test("cierra sesiones, cambia la clave y obliga a cambiarla", async () => {
    const admin = await makeUser("admin");
    const ana = await make("intern", "Ana");
    await db.update(user).set({ mustChangePassword: false }).where(eq(user.id, ana.userId));
    await signIn("ana@ejemplo.test", ana.temporaryPassword);

    const { temporaryPassword } = await resetPassword(admin.id, ana.userId);
    expect(await db.select().from(session)).toHaveLength(0);
    expect((await find(ana.userId)).mustChangePassword).toBe(true);
    await expect(signIn("ana@ejemplo.test", ana.temporaryPassword)).rejects.toThrow();
    await expect(signIn("ana@ejemplo.test", temporaryPassword)).resolves.toBeTruthy();

    const logs = await db.select().from(auditLogs);
    expect(logs.at(-1)).toMatchObject({ action: "account.reset-password", entityId: ana.userId });
    expect(JSON.stringify(logs)).not.toContain(temporaryPassword);
  });

  test("no sirve para la cuenta propia", async () => {
    const admin = await make("admin", "Jefa");
    await expect(resetPassword(admin.userId, admin.userId)).rejects.toThrow(
      "Para tu propia cuenta usa Cambiar contraseña.",
    );
  });
});

describe("lista de cuentas", () => {
  test("filtra por texto, rol y estado, en orden de nombre", async () => {
    await makeUser("intern", { name: "Zoe", email: "zoe@ejemplo.test" });
    await makeUser("intern", { name: "Ana 100%", email: "ana@ejemplo.test", active: false });
    await makeUser("staff", { name: "Beto", email: "beto@ejemplo.test" });
    const names = async (filter: Parameters<typeof listAccounts>[0]) =>
      (await listAccounts(filter)).map((row) => row.name);

    expect(await names({})).toEqual(["Ana 100%", "Beto", "Zoe"]);
    expect(await names({ query: "ZOE@" })).toEqual(["Zoe"]);
    expect(await names({ query: "%" })).toEqual(["Ana 100%"]);
    expect(await names({ role: "intern", active: true })).toEqual(["Zoe"]);
  });
});
