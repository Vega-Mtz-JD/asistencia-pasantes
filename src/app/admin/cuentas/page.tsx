import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/server/guard";

export default async function AccountsPage() {
  const user = await requireUser("admin");
  return <AppShell user={user} title="Cuentas">{null}</AppShell>;
}
