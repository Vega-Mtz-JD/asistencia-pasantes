import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Avatar } from "@/components/avatar";
import { Field, SelectField } from "@/components/form";
import { Button, buttonVariants } from "@/components/ui/button";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/roles";
import { listAccounts } from "@/server/accounts";
import { requireUser } from "@/server/guard";

export const metadata: Metadata = { title: "Cuentas" };

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

export default async function AccountsPage({ searchParams }: PageProps<"/admin/cuentas">) {
  const user = await requireUser("admin");
  const params = await searchParams;
  const [query, role, status] = [one(params.buscar), one(params.rol), one(params.estado)];
  const accounts = await listAccounts({
    query,
    role: ROLES.find((item): item is Role => item === role),
    active: status === "activas" ? true : status === "inactivas" ? false : undefined,
  });

  return (
    <AppShell user={user} title="Cuentas">
      <div className="grid gap-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <form className="grid grow gap-4 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
            <Field label="Buscar" name="buscar" type="search" placeholder="Nombre o correo" defaultValue={query} />
            <SelectField label="Rol" name="rol" defaultValue={role}>
              <option value="">Todos</option>
              {ROLES.map((item) => <option key={item} value={item}>{ROLE_LABELS[item]}</option>)}
            </SelectField>
            <SelectField label="Estado" name="estado" defaultValue={status}>
              <option value="">Todas</option>
              <option value="activas">Activas</option>
              <option value="inactivas">Inactivas</option>
            </SelectField>
            <Button type="submit" variant="outline" className="h-11 px-5">Filtrar</Button>
          </form>
          <Link href="/admin/cuentas/nueva" className={buttonVariants({ className: "h-11 px-5" })}>
            Crear cuenta
          </Link>
        </div>

        {accounts.length === 0 ? (
          <p>Ninguna cuenta coincide. Cambia la búsqueda o los filtros.</p>
        ) : (
          <ul className="divide-y border-y">
            {accounts.map((account) => (
              <li key={account.id}>
                <Link
                  href={`/admin/cuentas/${account.id}`}
                  className="grid gap-x-6 gap-y-0.5 px-2 py-3.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring sm:grid-cols-[1.2fr_1.4fr_8rem_6rem] sm:items-center"
                >
                  <span className="flex min-w-0 items-center gap-3 font-semibold max-sm:mb-1">
                    <Avatar id={account.id} name={account.name} />
                    <span className="min-w-0 break-words">{account.name}</span>
                  </span>
                  <span className="min-w-0 break-all text-muted-foreground">{account.email}</span>
                  <span>{ROLE_LABELS[account.role]}</span>
                  <span className={account.active ? "text-muted-foreground" : "font-semibold text-destructive"}>
                    {account.active ? "Activa" : "Inactiva"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
