import { Building2, CalendarDays, FileText, House, KeyRound, LayoutGrid, ListChecks, LogOut, PartyPopper, QrCode, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/session-actions";
import { Avatar } from "@/components/avatar";
import { MoreMenu } from "@/components/more-menu";
import { CreditsLink } from "@/components/notice-link";
import { NavLink } from "@/components/nav-link";
import { Mountain } from "@/components/mountain";
import { ROLE_LABELS, type Role } from "@/lib/roles";
import { SCENE, sceneAt } from "@/lib/scene";
import { laPazHour } from "@/lib/time";
import type { SessionUser } from "@/server/guard";
import { getWeather } from "@/server/weather";

type Item = { href: string; label: string; icon: LucideIcon };
const HOME: Item = { href: "/inicio", label: "Inicio", icon: House };
const CALENDAR: Item = { href: "/calendario", label: "Calendario", icon: CalendarDays };
const REPORTS: Item = { href: "/informes", label: "Informes", icon: FileText };
const MENU: Record<Role, Item[]> = {
  admin: [
    HOME,
    CALENDAR,
    REPORTS,
    { href: "/admin/cuentas", label: "Cuentas", icon: Users },
    { href: "/admin/areas", label: "Áreas", icon: LayoutGrid },
    { href: "/admin/feriados", label: "Feriados", icon: PartyPopper },
    { href: "/admin/oficina", label: "Oficina", icon: Building2 },
  ],
  supervisor: [HOME, { href: "/revision", label: "Revisión", icon: ListChecks }, CALENDAR, REPORTS],
  staff: [HOME, CALENDAR],
  viewer: [HOME, CALENDAR, REPORTS],
  intern: [
    HOME,
    { href: "/mi-qr", label: "Mi QR", icon: QrCode },
    { href: "/asistencia", label: "Mi asistencia", icon: CalendarDays },
  ],
};
/** Cuántos destinos entran en la barra del celular, además de Más. */
const IN_BAR = 4;

const SIDE_ITEM =
  "flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-white/85 outline-none hover:bg-white/12 hover:text-white focus-visible:ring-3 focus-visible:ring-sun aria-[current=page]:bg-white aria-[current=page]:font-semibold aria-[current=page]:text-[#131a38]";
const BAR_ITEM =
  "grid min-w-0 flex-1 cursor-pointer content-center justify-items-center gap-1 rounded-lg text-xs text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring aria-[current=page]:font-semibold aria-[current=page]:text-primary";
const SHEET_ITEM =
  "flex h-12 w-full items-center gap-3 rounded-lg px-3 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring aria-[current=page]:font-semibold";

const items = (list: Item[], className: string) => list.map(({ href, label, icon: Icon }) => (
  <NavLink key={href} href={href} className={className}>
    <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.75} />
    {label}
  </NavLink>
));

function Person({ user, soft }: { user: SessionUser; soft: string }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      <Avatar id={user.id} name={user.name} />
      <div className="min-w-0 text-sm leading-tight">
        <p className="line-clamp-2 font-semibold break-words">{user.name}</p>
        <p className={soft}>{ROLE_LABELS[user.role]}</p>
      </div>
    </div>
  );
}

function Account({ user, className }: { user: SessionUser; className: string }) {
  return (
    <>
      {!user.mustChangePassword && (
        <Link href="/cambiar-clave" className={className}>
          <KeyRound aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.75} />
          Contraseña
        </Link>
      )}
      <form action={signOut}>
        <button className={`${className} cursor-pointer`}>
          <LogOut aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.75} />
          Cerrar sesión
        </button>
      </form>
    </>
  );
}

/** Marco de las pantallas privadas: menú al costado o abajo, encabezado y contenido. */
export async function AppShell({ user, title, summary, hero, children }: {
  user: SessionUser;
  /** Título de la franja. */
  title?: string;
  /** Cifras o acciones debajo del título. */
  summary?: React.ReactNode;
  /** Encabezado propio, en lugar de la franja. Debe traer su h1. */
  hero?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const hour = laPazHour(new Date());
  const weather = await getWeather();
  // Con clave temporal solo puede cambiarla o salir.
  const menu = user.mustChangePassword ? [] : MENU[user.role];
  return (
    <div data-shell="" style={{ "--tint": SCENE[sceneAt(hour, weather)].tint } as React.CSSProperties}
      className="flex flex-1 flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:pb-0 print:block print:pb-0">
      <div className="sticky top-0 hidden h-dvh flex-col gap-1 overflow-y-auto bg-(--tint) px-3.5 py-6 text-white transition-colors duration-1000 lg:flex print:hidden">
        <p className="px-3 pb-6 text-lg leading-tight font-semibold [font-stretch:112%]">Asistencia<br />de pasantes</p>
        {menu.length > 0 && <nav aria-label="Principal" className="grid gap-1">{items(menu, SIDE_ITEM)}</nav>}
        <div className="mt-auto grid gap-1 pt-6">
          <Person user={user} soft="text-white/85" />
          <Account user={user} className={SIDE_ITEM} />
          <p className="mt-2 px-3 text-white/85"><CreditsLink /></p>
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        {hero ?? (
          <header className="relative isolate overflow-hidden px-5 pt-10 pb-10 text-white sm:px-10 sm:pt-14 print:hidden">
            <Mountain place="strip" hour={hour} weather={weather} />
            <h1 data-on-photo="large" className="max-w-6xl text-3xl font-semibold text-balance break-words sm:text-4xl">{title}</h1>
            {summary}
          </header>
        )}
        {children && <main className="w-full max-w-6xl flex-1 px-5 py-8 sm:px-10">{children}</main>}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 flex h-[calc(4.5rem+env(safe-area-inset-bottom))] border-t bg-card px-1 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] lg:hidden print:hidden">
        {menu.length > 0 && (
          <nav aria-label="Principal" className="flex min-w-0" style={{ flex: Math.min(menu.length, IN_BAR) }}>
            {items(menu.slice(0, IN_BAR), BAR_ITEM)}
          </nav>
        )}
        <MoreMenu className={BAR_ITEM}>
          <Person user={user} soft="text-muted-foreground" />
          <div className="mt-2 grid border-t pt-2">
            {items(menu.slice(IN_BAR), SHEET_ITEM)}
            <Account user={user} className={SHEET_ITEM} />
            <p className="p-3"><CreditsLink /></p>
          </div>
        </MoreMenu>
      </div>
    </div>
  );
}
