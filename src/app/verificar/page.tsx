import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/server/guard";

export const metadata: Metadata = { title: "Verificar" };

export default async function VerifyPage({ searchParams }: PageProps<"/verificar">) {
  const user = await requireUser("staff", "supervisor");
  const { vencido } = await searchParams;
  return (
    <AppShell user={user} title="Verificar asistencia">
      {vencido && <p className="text-lg">El QR ya venció. Pide al pasante que lo muestre de nuevo.</p>}
    </AppShell>
  );
}
