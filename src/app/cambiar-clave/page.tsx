import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getSessionUser } from "@/server/guard";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Cambiar contraseña" };

export default async function ChangePasswordPage() {
  // No usa requireUser: esa función envía aquí a quien tiene clave temporal.
  const user = await getSessionUser();
  if (!user?.active) redirect("/ingresar");
  return (
    <AppShell user={user} title="Cambia tu contraseña">
      {user.mustChangePassword && (
        <p className="mb-6 max-w-prose">
          Entraste con una contraseña temporal. Elige una que solo tú conozcas para continuar.
        </p>
      )}
      <PasswordForm />
    </AppShell>
  );
}
