import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/server/guard";
import { NewAccountForm } from "./new-account-form";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function NewAccountPage() {
  const user = await requireUser("admin");
  return (
    <AppShell user={user} title="Crear cuenta">
      <NewAccountForm />
    </AppShell>
  );
}
