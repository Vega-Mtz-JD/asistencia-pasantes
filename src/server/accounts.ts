import { randomInt } from "node:crypto";
import { APIError } from "better-auth/api";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { and, asc, eq, ilike, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { account, session, user } from "@/db/schema";
import { ROLES, type Role } from "@/lib/roles";
import { logAudit } from "./audit";
import { auth } from "./auth";
import { UserError } from "./errors";
import type { SessionUser } from "./guard";

export type AccountRow = Omit<SessionUser, "mustChangePassword">;

const accountInput = z.object({
  name: z.string().trim().min(1, "Escribe el nombre.").max(120, "El nombre es demasiado largo."),
  email: z.string().trim().toLowerCase().pipe(z.email("Escribe un correo válido.")),
  role: z.enum(ROLES, "Elige un rol."),
});

// Sin 0, O, 1, l ni I: la clave se dicta o se copia a mano.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const temporaryPasswordOf = (length = 14) =>
  Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

const UNIQUE_VIOLATION = "23505";
export const isUniqueViolation = (error: unknown) =>
  error instanceof Error &&
  (error.cause as { code?: string } | undefined)?.code === UNIQUE_VIOLATION;

export async function createAccount(
  actorId: string | null,
  input: { name: string; email: string; role: Role },
): Promise<{ userId: string; temporaryPassword: string }> {
  const parsed = accountInput.safeParse(input);
  if (!parsed.success) throw new UserError(parsed.error.issues[0].message);

  const temporaryPassword = temporaryPasswordOf();
  const password = await hashPassword(temporaryPassword);
  try {
    return await db.transaction(async (tx) => {
      const [{ id: userId }] = await tx.insert(user).values(parsed.data).returning({ id: user.id });
      await tx
        .insert(account)
        .values({ userId, accountId: userId, providerId: "credential", password });
      await logAudit(tx, {
        actorId, action: "account.create", entity: "user", entityId: userId, after: parsed.data,
      });
      return { userId, temporaryPassword };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError("Ya existe una cuenta con ese correo.");
    throw error;
  }
}

/** Cambia la clave de quien tiene la sesión y cierra sus demás sesiones. */
export async function changeOwnPassword(
  userId: string,
  headers: Headers,
  input: { current: string; next: string; repeat: string },
): Promise<void> {
  if (input.next.length < 10) throw new UserError("Usa al menos 10 caracteres.");
  if (input.next.length > 128) throw new UserError("Usa como máximo 128 caracteres.");
  if (input.next === input.current)
    throw new UserError("La contraseña nueva debe ser distinta de la actual.");
  if (input.next !== input.repeat) throw new UserError("Las contraseñas nuevas no coinciden.");

  try {
    await auth.api.changePassword({
      headers,
      body: {
        currentPassword: input.current, newPassword: input.next, revokeOtherSessions: true,
      },
    });
  } catch (error) {
    if (error instanceof APIError && error.body?.code === "INVALID_PASSWORD")
      throw new UserError("La contraseña actual no es correcta.");
    throw error;
  }
  await db.transaction(async (tx) => {
    await tx.update(user).set({ mustChangePassword: false }).where(eq(user.id, userId));
    await logAudit(tx, {
      actorId: userId, action: "account.change-password", entity: "user", entityId: userId,
    });
  });
}

const accountRow = {
  id: user.id, name: user.name, email: user.email, role: user.role, active: user.active,
};

export async function listAccounts(filter: {
  query?: string;
  role?: Role;
  active?: boolean;
}): Promise<AccountRow[]> {
  // En LIKE, % y _ son comodines: aquí se buscan tal cual.
  const text = filter.query?.trim().replace(/[\\%_]/g, "\\$&");
  return db
    .select(accountRow)
    .from(user)
    .where(
      and(
        text ? or(ilike(user.name, `%${text}%`), ilike(user.email, `%${text}%`)) : undefined,
        filter.role && eq(user.role, filter.role),
        filter.active === undefined ? undefined : eq(user.active, filter.active),
      ),
    )
    .orderBy(asc(user.name), asc(user.id));
}

export async function getAccount(userId: string): Promise<AccountRow | null> {
  const [row] = await db.select(accountRow).from(user).where(eq(user.id, userId));
  return row ?? null;
}

const NOT_FOUND = "Esa cuenta ya no existe.";

export async function setAccountActive(
  actorId: string,
  userId: string,
  active: boolean,
): Promise<void> {
  if (!active && actorId === userId) throw new UserError("No puedes desactivar tu propia cuenta.");
  await db.transaction(async (tx) => {
    // Bloquear a los administradores pone en fila a dos que se desactiven a la vez.
    if (!active) {
      const admins = await tx
        .select({ id: user.id })
        .from(user)
        .where(and(eq(user.role, "admin"), eq(user.active, true)))
        .orderBy(asc(user.id))
        .for("update");
      if (admins.length === 1 && admins[0].id === userId)
        throw new UserError("Debe quedar al menos un administrador activo.");
    }
    const [changed] = await tx
      .update(user)
      .set({ active })
      .where(and(eq(user.id, userId), ne(user.active, active)))
      .returning({ id: user.id });
    if (!changed) {
      if (!(await tx.$count(user, eq(user.id, userId)))) throw new UserError(NOT_FOUND);
      return;
    }
    if (!active) await tx.delete(session).where(eq(session.userId, userId));
    await logAudit(tx, {
      actorId, action: active ? "account.activate" : "account.deactivate",
      entity: "user", entityId: userId, before: { active: !active }, after: { active },
    });
  });
}

export async function resetPassword(
  actorId: string,
  userId: string,
): Promise<{ temporaryPassword: string }> {
  if (actorId === userId) throw new UserError("Para tu propia cuenta usa Cambiar contraseña.");
  const temporaryPassword = temporaryPasswordOf();
  const password = await hashPassword(temporaryPassword);
  await db.transaction(async (tx) => {
    const [changed] = await tx
      .update(user)
      .set({ mustChangePassword: true })
      .where(eq(user.id, userId))
      .returning({ id: user.id });
    if (!changed) throw new UserError(NOT_FOUND);
    await tx
      .update(account)
      .set({ password })
      .where(and(eq(account.userId, userId), eq(account.providerId, "credential")));
    await tx.delete(session).where(eq(session.userId, userId));
    await logAudit(tx, {
      actorId, action: "account.reset-password", entity: "user", entityId: userId,
    });
  });
  return { temporaryPassword };
}
