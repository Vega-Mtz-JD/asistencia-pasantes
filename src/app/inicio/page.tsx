import type { Metadata } from "next";
import Link from "next/link";
import { AppShell, TopBar } from "@/components/app-shell";
import { AlertList } from "@/components/alert-list";
import { NoticeLink } from "@/components/notice-link";
import { Sky } from "@/components/sky";
import { TodayPanel } from "@/components/today-panel";
import { lastMonth, readMonth } from "@/lib/month";
import { addDays, laPazDate, laPazHour } from "@/lib/time";
import { listAlerts } from "@/server/alerts";
import { requireUser, type SessionUser } from "@/server/guard";
import { needsNotice } from "@/server/notice";
import { listReviewable } from "@/server/review";
import { explainEmpty } from "@/server/scope";
import { getTodayPanel } from "@/server/today";
import { toQuery } from "@/app/informes/query";
import { HOW_TO_SCAN } from "@/app/verificar/how-to-scan";
import { loadHome } from "./home-state";
import { InternBoard } from "./intern-board";
import { MarkPanel } from "./mark-panel";
import { NoticeCard } from "./notice-card";

export const metadata: Metadata = { title: "Inicio" };

const REPORTS = ["/informes", "Informes", "Mira asistencias, atrasos y horas entre dos fechas, y descárgalos."];
const SECTIONS = [
  REPORTS,
  ["/admin/cuentas", "Cuentas", "Crea cuentas, asigna roles y horarios, y restablece contraseñas."],
  ["/admin/areas", "Áreas", "Define las áreas de la oficina y su piso."],
  ["/admin/feriados", "Feriados", "Marca los días en que no se espera asistencia."],
  ["/admin/oficina", "Oficina", "Indica dónde queda, para reconocer las marcas hechas ahí."],
];

export default async function HomePage({ searchParams }: PageProps<"/inicio">) {
  const user = await requireUser();
  if (user.role === "intern") {
    const { mes } = await searchParams;
    return <InternHome user={user} month={readMonth(mes, lastMonth())} />;
  }
  return (
    <AppShell user={user} title={`Hola, ${user.name.split(" ")[0]}`}>
      {user.role === "staff" ? <p className="max-w-prose text-lg">{HOW_TO_SCAN}</p> : <Overview user={user} />}
    </AppShell>
  );
}

/** Lo de hoy, lo que conviene mirar y las secciones de cada rol. */
async function Overview({ user }: { user: SessionUser }) {
  const { id, role } = user;
  const [today, alerts, people] = await Promise.all([
    getTodayPanel(id),
    role === "viewer" ? null : listAlerts(id),
    role === "supervisor" ? listReviewable(id) : [],
  ]);
  const pending = people.reduce((sum, person) => sum + person.pending, 0);
  const review = ["/revision", "Revisión", pending
    ? `${pending === 1 ? "1 día" : `${pending} días`} por revisar.`
    : "No tienes días por revisar."];
  const sections = role === "admin" ? SECTIONS : role === "supervisor" ? [review, REPORTS] : [REPORTS];
  const yesterday = addDays(laPazDate(new Date()), -1);

  return (
    <div className="grid gap-10">
      {(today.length > 0 || (alerts && alerts.length > 0)) && (
        <div className="grid gap-10 lg:grid-cols-2">
          {today.length > 0 && <TodayPanel people={today} />}
          {alerts && (
            <AlertList people={alerts} href={({ internId, alerts }) => {
              if (role === "supervisor") return `/revision/${internId}`;
              // Un informe que incluya los días de los avisos.
              const from = alerts.flatMap((alert) => alert.dates).sort()[0];
              const year = addDays(from, 365);
              return `/informes/${internId}?${toQuery({ from, to: year < yesterday ? year : yesterday })}`;
            }} />
          )}
        </div>
      )}
      {role !== "admin" && today.length === 0 && people.length === 0 && (
        <p className="max-w-prose text-lg">{await explainEmpty(id)}</p>
      )}
      <ul className="divide-y border-y">
        {sections.map(([href, label, description]) => (
          <li key={href}>
            <Link href={href} className="grid gap-1 rounded-lg px-3 py-5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring">
              <span className="text-lg font-semibold">{label}</span>
              <span className="text-muted-foreground">{description}</span>
            </Link>
          </li>
        ))}
      </ul>
      {role === "supervisor" && <p className="max-w-prose text-muted-foreground">{HOW_TO_SCAN}</p>}
    </div>
  );
}

async function InternHome({ user, month }: { user: SessionUser; month: string }) {
  const [home, unread] = await Promise.all([loadHome(user.id), needsNotice(user.id)]);
  return (
    <main className="flex-1">
      <div className="relative isolate overflow-hidden px-5 pt-4 pb-14 text-white sm:px-10 sm:pb-20">
        <Sky initialHour={laPazHour(new Date())} />
        <div className="mx-auto grid w-full max-w-[59rem] gap-8 sm:gap-12">
          <header><TopBar user={user} /></header>
          <div className="grid gap-5">
            <h1 id="saludo" tabIndex={-1} className="text-2xl font-medium outline-none">Hola, {user.name.split(" ")[0]}</h1>
            {unread && <NoticeCard />}
            {home ? (
              <MarkPanel initial={home} />
            ) : (
              <p className="max-w-md rounded-2xl bg-[#101a4a]/90 px-5 py-4 text-lg">
                Faltan datos en tu cuenta. Pide al administrador que los complete.
              </p>
            )}
            {!unread && <NoticeLink />}
          </div>
        </div>
      </div>
      {home && <InternBoard userId={user.id} month={month} />}
    </main>
  );
}
