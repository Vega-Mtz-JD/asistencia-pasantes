import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ROLES, type Role } from "@/lib/roles";
import { auth } from "./auth";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  mustChangePassword: boolean;
};

export function checkAccess(
  user: SessionUser | null,
  allowed: readonly Role[],
): "ok" | "login" | "change-password" | "forbidden" {
  if (!user?.active) return "login";
  if (user.mustChangePassword) return "change-password";
  return allowed.includes(user.role) ? "ok" : "forbidden";
}

/** Usuario de la sesión, leído de la base en cada llamada, o null. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  return (session?.user as SessionUser | undefined) ?? null;
}

const DESTINATION = {
  login: "/ingresar",
  "change-password": "/cambiar-clave",
  forbidden: "/sin-permiso",
} as const;

/**
 * Primera línea de toda página y acción de servidor privada.
 * Sin roles, acepta a cualquier persona con la cuenta activa.
 */
export async function requireUser(...allowed: Role[]): Promise<SessionUser> {
  const user = await getSessionUser();
  const access = checkAccess(user, allowed.length ? allowed : ROLES);
  if (access !== "ok") redirect(DESTINATION[access]);
  return user!;
}
