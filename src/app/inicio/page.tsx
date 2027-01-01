import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/server/guard";

export const metadata: Metadata = { title: "Inicio" };

const SECTIONS = [
  ["/admin/cuentas", "Cuentas", "Crea cuentas, asigna roles y horarios, y restablece contraseñas."],
  ["/admin/areas", "Áreas", "Define las áreas de la oficina y su piso."],
  ["/admin/feriados", "Feriados", "Marca los días en que no se espera asistencia."],
  ["/admin/oficina", "Oficina", "Indica dónde queda, para reconocer las marcas hechas ahí."],
];

export default async function HomePage() {
  const user = await requireUser();
  return (
    <AppShell user={user} title={`Hola, ${user.name.split(" ")[0]}`}>
      {user.role === "admin" ? (
        <ul className="divide-y">
          {SECTIONS.map(([href, label, description]) => (
            <li key={href}>
              <Link href={href} className="grid gap-1 rounded-lg px-3 py-5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring">
                <span className="text-lg font-semibold">{label}</span>
                <span className="text-muted-foreground">{description}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="max-w-prose text-lg">
          Tu cuenta está lista. Aquí aparecerán tus opciones de asistencia.
        </p>
      )}
    </AppShell>
  );
}
