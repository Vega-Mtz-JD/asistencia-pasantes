import { randomInt } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { db } from "@/db";
import { account, user } from "@/db/schema";
import { ROLES, type Role } from "@/lib/roles";
import { logAudit } from "./audit";
import { UserError } from "./errors";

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
