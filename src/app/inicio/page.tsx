import type { Metadata } from "next";
import Link from "next/link";
import { AppShell, TopBar } from "@/components/app-shell";
import { Sky } from "@/components/sky";
import { laPazHour } from "@/lib/time";
import { requireUser, type SessionUser } from "@/server/guard";
import { HOW_TO_SCAN } from "@/app/verificar/how-to-scan";
import { loadHome } from "./home-state";
import { MarkPanel } from "./mark-panel";

export const metadata: Metadata = { title: "Inicio" };

const SECTIONS = [
  ["/admin/cuentas", "Cuentas", "Crea cuentas, asigna roles y horarios, y restablece contraseñas."],
  ["/admin/areas", "Áreas", "Define las áreas de la oficina y su piso."],
  ["/admin/feriados", "Feriados", "Marca los días en que no se espera asistencia."],
  ["/admin/oficina", "Oficina", "Indica dónde queda, para reconocer las marcas hechas ahí."],
];

export default async function HomePage() {
  const user = await requireUser();
  if (user.role === "intern") return <InternHome user={user} />;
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
        <div className="grid gap-6">
          {user.role === "supervisor" && (
            <Link href="/revision" className="grid gap-1 rounded-lg border px-5 py-5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring">
              <span className="text-lg font-semibold">Revisión</span>
              <span className="text-muted-foreground">
                Acepta los días acumulados de tus pasantes, o pregunta por los que tengan dudas.
              </span>
            </Link>
          )}
          <p className="max-w-prose text-lg">
            {user.role === "viewer"
              ? "Tu cuenta está lista. Aquí aparecerán tus opciones de asistencia."
              : HOW_TO_SCAN}
          </p>
        </div>
      )}
    </AppShell>
  );
}

async function InternHome({ user }: { user: SessionUser }) {
  const home = await loadHome(user.id);
  return (
    <div className="relative isolate flex flex-1 flex-col overflow-hidden px-5 pt-4 pb-10 text-white sm:px-10">
      <Sky initialHour={laPazHour(new Date())} />
      <div className="mx-auto grid w-full max-w-[59rem] gap-8 sm:gap-12">
        <header><TopBar user={user} /></header>
        <main className="grid gap-5">
          <h1 className="text-2xl font-medium">Hola, {user.name.split(" ")[0]}</h1>
          {home ? (
            <MarkPanel initial={home} />
          ) : (
            <p className="max-w-md rounded-2xl bg-[#101a4a]/90 px-5 py-4 text-lg">
              Faltan datos en tu cuenta. Pide al administrador que los complete.
            </p>
          )}
        </main>
      </div>
    </div>
  );
}
