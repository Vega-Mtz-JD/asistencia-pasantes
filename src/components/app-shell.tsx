import Link from "next/link";
import { signOut } from "@/app/session-actions";
import { NavLink } from "@/components/nav-link";
import { Sky } from "@/components/sky";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { laPazHour } from "@/lib/time";
import type { SessionUser } from "@/server/guard";

const HOME = { href: "/inicio", label: "Inicio" };
const CALENDAR = { href: "/calendario", label: "Calendario" };
const REPORTS = { href: "/informes", label: "Informes" };
const MENU: Record<Role, { href: string; label: string }[]> = {
  admin: [
    HOME,
    CALENDAR,
    REPORTS,
    { href: "/admin/cuentas", label: "Cuentas" },
    { href: "/admin/areas", label: "Áreas" },
    { href: "/admin/feriados", label: "Feriados" },
    { href: "/admin/oficina", label: "Oficina" },
  ],
  supervisor: [HOME, { href: "/revision", label: "Revisión" }, CALENDAR, REPORTS],
  staff: [HOME, CALENDAR],
  viewer: [HOME, CALENDAR, REPORTS],
  intern: [HOME, { href: "/mi-qr", label: "Mi QR" }, { href: "/asistencia", label: "Mi asistencia" }],
};

const headerButton =
  "inline-block rounded-full border border-white/50 px-3.5 py-1.5 text-sm font-medium outline-none hover:bg-white/15 focus-visible:ring-3 focus-visible:ring-[#ffd68a]";

/** Nombre, menú y salida. Va sobre el cielo. */
export function TopBar({ user }: { user: SessionUser }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="leading-tight">
        <p className="font-semibold">{user.name}</p>
        <p className="text-sm">{ROLE_LABELS[user.role]}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {!user.mustChangePassword && (
          <Link href="/cambiar-clave" className={headerButton}>Contraseña</Link>
        )}
        <form action={signOut}>
          <button className={headerButton}>Cerrar sesión</button>
        </form>
      </div>
      {!user.mustChangePassword && MENU[user.role].length > 1 && (
        <nav aria-label="Principal" className="-mx-1 flex w-full flex-wrap gap-1 p-1">
          {MENU[user.role].map(({ href, label }) => (
            <NavLink key={href} href={href}>{label}</NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}

/** Marco de las pantallas privadas: cielo arriba y fondo liso para trabajar. */
export function AppShell({
  user,
  title,
  children,
}: {
  user: SessionUser;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="relative isolate overflow-hidden px-5 pt-4 pb-10 text-white sm:px-10 sm:pb-14">
        <Sky strip initialHour={laPazHour(new Date())} />
        <div className="mx-auto grid max-w-[59rem] gap-8">
          <TopBar user={user} />
          <h1 className="text-4xl font-light tracking-tight text-balance sm:text-5xl">{title}</h1>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8 sm:px-10">{children}</main>
    </>
  );
}
