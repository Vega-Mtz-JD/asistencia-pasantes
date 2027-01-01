import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ROLE_LABELS } from "@/lib/roles";
import { getAccount } from "@/server/accounts";
import { requireUser } from "@/server/guard";
import { AccountActions } from "./account-actions";

export const metadata: Metadata = { title: "Cuenta" };

export default async function AccountPage({ params }: PageProps<"/admin/cuentas/[id]">) {
  const user = await requireUser("admin");
  const account = await getAccount((await params).id);
  if (!account) notFound();

  return (
    <AppShell user={user} title={account.name}>
      <div className="grid gap-10">
        <p className="text-lg">
          {ROLE_LABELS[account.role]}, {account.email}
          {!account.active && <strong className="text-destructive"> (cuenta inactiva)</strong>}
        </p>
        {account.id === user.id ? (
          <p className="text-muted-foreground">Esta es tu cuenta. Tu contraseña se cambia desde el encabezado.</p>
        ) : (
          <AccountActions userId={account.id} active={account.active} />
        )}
      </div>
    </AppShell>
  );
}
