import type { Metadata } from "next";
import { headers } from "next/headers";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/server/guard";
import { getOffice } from "@/server/office";
import { clientIp } from "@/server/request-info";
import { OfficeForm } from "./office-form";

export const metadata: Metadata = { title: "Oficina" };

export default async function OfficePage() {
  const user = await requireUser("admin");
  return (
    <AppShell user={user} title="Oficina">
      <div className="grid gap-8">
        <p className="max-w-prose">
          Al marcar, el sistema compara la ubicación del pasante con la de la oficina. Estar lejos no le impide
          marcar: solo queda anotado. Mientras no guardes la oficina, no se pide ubicación a nadie.
        </p>
        <OfficeForm office={await getOffice()} currentIp={clientIp(await headers())} />
      </div>
    </AppShell>
  );
}
