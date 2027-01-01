import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/server/guard";
import { listAreas } from "@/server/organization";
import { AreaForm, AreaRow } from "./area-form";

export const metadata: Metadata = { title: "Áreas" };

export default async function AreasPage() {
  const user = await requireUser("admin");
  const areas = await listAreas();
  return (
    <AppShell user={user} title="Áreas">
      <div className="grid gap-10">
        {areas.length === 0 ? (
          <p>Todavía no hay áreas. Agrega la primera para poder ubicar a los pasantes.</p>
        ) : (
          <ul className="divide-y border-y">
            {areas.map((area) => <AreaRow key={area.id} area={area} />)}
          </ul>
        )}
        <section className="grid gap-4">
          <h2 className="text-2xl font-semibold">Área nueva</h2>
          {/* La clave cambia al agregar una, y así el formulario vuelve a estar vacío. */}
          <AreaForm key={areas.length} />
        </section>
      </div>
    </AppShell>
  );
}
