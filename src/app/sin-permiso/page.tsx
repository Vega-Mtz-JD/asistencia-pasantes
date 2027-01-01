import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/server/guard";

export const metadata: Metadata = { title: "Sin permiso" };

export default async function ForbiddenPage() {
  const user = await requireUser();
  return (
    <AppShell user={user} title="Acceso restringido">
      <p className="text-lg">No tienes permiso para ver esta página.</p>
      <Link href="/inicio" className="mt-4 inline-block font-semibold text-primary underline underline-offset-4">
        Volver al inicio
      </Link>
    </AppShell>
  );
}
