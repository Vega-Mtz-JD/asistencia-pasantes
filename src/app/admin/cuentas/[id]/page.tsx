import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { ROLE_LABELS } from "@/lib/roles";
import { getAccount } from "@/server/accounts";
import { requireUser } from "@/server/guard";
import { getAssignments, getIntern, listAreas, listInterns } from "@/server/organization";
import { AccountActions } from "./account-actions";
import { AssignmentsForm } from "./assignments-form";
import { DetailsForm } from "./details-form";
import { InternForm } from "./intern-form";

export const metadata: Metadata = { title: "Cuenta" };

export default async function AccountPage({ params }: PageProps<"/admin/cuentas/[id]">) {
  const user = await requireUser("admin");
  const account = await getAccount((await params).id);
  if (!account) notFound();

  return (
    <AppShell user={user} title={account.name}>
      <div className="grid grid-cols-1 gap-10">
        <p className="text-lg break-words">
          {ROLE_LABELS[account.role]}, {account.email}
          {!account.active && <strong className="text-destructive"> (cuenta inactiva)</strong>}
        </p>
        <DetailsForm account={account} own={account.id === user.id} />
        {account.role === "intern" && (
          <InternForm userId={account.id} areas={await listAreas()} intern={await getIntern(account.id)} />
        )}
        {(account.role === "supervisor" || account.role === "viewer") && (
          <AssignmentsForm
            assigneeId={account.id}
            areas={await listAreas()}
            interns={await listInterns()}
            current={await getAssignments(account.id)}
          />
        )}
        {account.id === user.id ? (
          <p className="text-muted-foreground">Esta es tu cuenta. Tu contraseña se cambia desde el menú.</p>
        ) : (
          <AccountActions userId={account.id} active={account.active} />
        )}
      </div>
    </AppShell>
  );
}
