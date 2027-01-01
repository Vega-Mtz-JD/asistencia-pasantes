import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { db } from "@/db";
import { auditLogs, session, user } from "@/db/schema";
import type { Role } from "@/lib/roles";
import {
  createAccount, listAccounts, resetPassword, setAccountActive, updateAccount,
} from "@/server/accounts";
import { auth } from "@/server/auth";
import { saveArea, saveIntern, setAssignments } from "@/server/organization";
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

describe("corregir datos", () => {
  const HAS_DATA = "Esta cuenta ya tiene datos de su rol. Desactívala y crea otra.";

  test("cambia nombre y correo, y se ingresa con el nuevo", async () => {
    const admin = await makeUser("admin");
    const { userId, temporaryPassword } = await make("intern", "Anna");
    await updateAccount(admin.id, userId, { name: " Ana Quispe ", email: " ANA@ejemplo.test ", role: "intern" });
    expect(await find(userId)).toMatchObject({ name: "Ana Quispe", email: "ana@ejemplo.test" });
    await signIn("ana@ejemplo.test", temporaryPassword);
    await expect(signIn("anna@ejemplo.test", temporaryPassword)).rejects.toThrow();
    const log = (await db.select().from(auditLogs)).find((row) => row.action === "account.update");
    expect(log).toMatchObject({
      actorId: admin.id, entityId: userId,
      before: { name: "Anna", email: "anna@ejemplo.test", role: "intern" },
      after: { name: "Ana Quispe", email: "ana@ejemplo.test", role: "intern" },
    });
  });

  test("guardar sin cambios no agrega un registro", async () => {
    const admin = await makeUser("admin");
    const ana = await makeUser("intern");
    await updateAccount(admin.id, ana.id, { name: ana.name, email: ana.email, role: "intern" });
    expect(await actions()).toEqual([]);
  });

  test("rechaza un correo usado, datos inválidos y cuentas que no existen", async () => {
    const admin = await makeUser("admin");
    const ana = await makeUser("intern");
    const data = { name: "Ana", email: "ana@ejemplo.test", role: "intern" as const };
    await expect(updateAccount(admin.id, ana.id, { ...data, email: admin.email })).rejects.toThrow("Ya existe una cuenta con ese correo.");
    await expect(updateAccount(admin.id, ana.id, { ...data, name: " " })).rejects.toThrow("Escribe el nombre.");
    await expect(updateAccount(admin.id, "nadie", data)).rejects.toThrow("Esa cuenta ya no existe.");
  });

  test("el rol cambia solo si la cuenta no tiene datos del anterior", async () => {
    const admin = await makeUser("admin");
    const [free, ana, boss] = [await makeUser("staff"), await makeUser("intern"), await makeUser("supervisor")];
    const change = (row: typeof ana, role: Role, name = row.name) =>
      updateAccount(admin.id, row.id, { name, email: row.email, role });
    await change(free, "supervisor");
    expect((await find(free.id)).role).toBe("supervisor");

    const areaId = await saveArea(admin.id, { name: "Sistemas", floor: "2" });
    await saveIntern(admin.id, {
      userId: ana.id, areaId, career: "Sistemas", startDate: "2027-01-04", toleranceMinutes: 15,
      schedule: [{ weekday: 1, startTime: "08:00", endTime: "12:00" }],
    });
    await setAssignments(admin.id, boss.id, { internIds: [ana.id], areaIds: [] });
    await expect(change(ana, "staff")).rejects.toThrow(HAS_DATA);
    await expect(change(boss, "staff")).rejects.toThrow(HAS_DATA);
    await change(ana, "intern", "Ana Corregida");
    expect(await find(ana.id)).toMatchObject({ name: "Ana Corregida", role: "intern" });
  });

  test("nadie cambia su propio rol, pero sí su nombre", async () => {
    const admin = await makeUser("admin");
    await makeUser("admin");
    const data = { name: "Jefa Nueva", email: admin.email };
    await expect(updateAccount(admin.id, admin.id, { ...data, role: "staff" })).rejects.toThrow("No puedes cambiar tu propio rol.");
    await updateAccount(admin.id, admin.id, { ...data, role: "admin" });
    expect((await find(admin.id)).name).toBe("Jefa Nueva");
  });

  test("si dos administradores se quitan el rol a la vez, queda uno", async () => {
    const [a, b] = [await makeUser("admin"), await makeUser("admin")];
    const demote = (by: typeof a, row: typeof a) =>
      updateAccount(by.id, row.id, { name: row.name, email: row.email, role: "staff" });
    await Promise.allSettled([demote(a, b), demote(b, a)]);
    expect((await db.select().from(user)).filter((row) => row.role === "admin")).toHaveLength(1);
  });

  test("corregir la cuenta y guardar su pasantía a la vez no se traban", async () => {
    const admin = await makeUser("admin");
    const ana = await makeUser("intern");
    const areaId = await saveArea(admin.id, { name: "Sistemas", floor: "2" });
    const saves = Array.from({ length: 12 }, (_, i) => [
      updateAccount(admin.id, ana.id, { name: `Ana ${i}`, email: ana.email, role: "intern" }),
      saveIntern(admin.id, {
        userId: ana.id, areaId, career: `Carrera ${i}`, startDate: "2027-01-04", toleranceMinutes: 15,
        schedule: [{ weekday: 1, startTime: "08:00", endTime: "12:00" }],
      }),
    ]).flat();
    const results = await Promise.allSettled(saves);
    expect(results.filter((result) => result.status === "rejected")).toEqual([]);
  });
});
