import type { Metadata } from "next";
import Link from "next/link";
import { AppShell, TopBar } from "@/components/app-shell";
import { AlertList } from "@/components/alert-list";
import { NoticeLink } from "@/components/notice-link";
import { Sky } from "@/components/sky";
import { TeamBoard } from "@/components/team-board";
import { lastMonth, readMonth } from "@/lib/month";
import { addDays, formatDay, laPazDate, laPazHour, laPazTime } from "@/lib/time";
import { KIND_LABELS } from "@/lib/workday";
import { listAlerts } from "@/server/alerts";
import { requireUser, type SessionUser } from "@/server/guard";
import { needsNotice } from "@/server/notice";
import { listReviewable } from "@/server/review";
import { explainEmpty } from "@/server/scope";
import { getTeam } from "@/server/team";
import { listVerified } from "@/server/verifications";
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
      {user.role === "staff" ? <StaffHome userId={user.id} /> : <Overview user={user} />}
    </AppShell>
  );
}

/** Cómo verificar y a quiénes verificó, sin horas de pasantes. */
async function StaffHome({ userId }: { userId: string }) {
  const verified = await listVerified(userId);
  const byDay = [...Map.groupBy(verified, ({ at }) => laPazDate(at))];
  return (
    <div className="grid gap-10">
      <p className="max-w-prose text-lg">{HOW_TO_SCAN}</p>
      <section aria-labelledby="verificaste" className="grid gap-4">
        <h2 id="verificaste" className="text-2xl font-semibold">Verificaste en los últimos 30 días</h2>
        {byDay.length === 0 && <p className="text-muted-foreground">Todavía no verificaste a nadie.</p>}
        {byDay.map(([date, rows]) => (
          <div key={date} className="overflow-hidden rounded-xl border bg-card">
            <h3 className="border-b bg-muted px-4 py-3 font-semibold first-letter:uppercase sm:px-6">{formatDay(date)}</h3>
            <ul className="divide-y">
              {rows.map(({ at, name, areaName, kind }) => (
                <li key={`${at.getTime()} ${name}`} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3 sm:px-6">
                  <p className="min-w-0 break-words">
                    <span className="font-semibold">{name}</span>{" "}
                    <span className="text-muted-foreground">{areaName}</span>
                  </p>
                  <p className="tabular-nums">{KIND_LABELS[kind]}, verificada a las {laPazTime(at)}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}

/** Cómo va el equipo, lo que conviene mirar y las secciones de cada rol. */
async function Overview({ user }: { user: SessionUser }) {
  const { id, role } = user;
  const [team, alerts, people] = await Promise.all([
    getTeam(id),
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
      {team.people.length > 0 && <TeamBoard team={team} byArea={role === "admin"} />}
      {alerts && (team.people.length > 0 || alerts.length > 0) && (
        <AlertList people={alerts} href={({ internId, alerts }) => {
          if (role === "supervisor") return `/revision/${internId}`;
          // Un informe que incluya los días de los avisos.
          const from = alerts.flatMap((alert) => alert.dates).sort()[0];
          const year = addDays(from, 365);
          return `/informes/${internId}?${toQuery({ from, to: year < yesterday ? year : yesterday })}`;
        }} />
      )}
      {role !== "admin" && team.people.length === 0 && people.length === 0 && (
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
