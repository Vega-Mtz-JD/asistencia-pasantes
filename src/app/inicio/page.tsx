import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { AlertList } from "@/components/alert-list";
import { NoticeLink } from "@/components/notice-link";
import { buttonVariants } from "@/components/ui/button";
import { TeamBoard } from "@/components/team-board";
import { lastMonth, monthName, readMonth } from "@/lib/month";
import { addDays, formatDay, laPazDate, laPazTime } from "@/lib/time";
import { KIND_LABELS } from "@/lib/workday";
import { listAlerts } from "@/server/alerts";
import { requireUser, type SessionUser } from "@/server/guard";
import { needsNotice } from "@/server/notice";
import { listReviewable } from "@/server/review";
import { explainEmpty } from "@/server/scope";
import { getTeam } from "@/server/team";
import { listVerified } from "@/server/verifications";
import { getWeather } from "@/server/weather";
import { toQuery } from "@/app/informes/query";
import { HOW_TO_SCAN } from "@/app/verificar/how-to-scan";
import { loadHome } from "./home-state";
import { InternBoard } from "./intern-board";
import { InternHero } from "./intern-hero";
import { MarkPanel } from "./mark-panel";
import { NoticeCard } from "./notice-card";

export const metadata: Metadata = { title: "Inicio" };

const greet = (user: SessionUser) => `Hola, ${user.name.split(" ")[0]}`;

/** Por dónde comenzar mientras no haya pasantes. */
const SECTIONS = [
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
  if (user.role !== "staff") return <Overview user={user} />;
  return <AppShell user={user} title={greet(user)}><StaffHome userId={user.id} /></AppShell>;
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

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <p className="grid gap-0.5">
      <strong data-on-photo="large" className="w-fit text-4xl leading-none font-semibold tabular-nums [font-stretch:118%] sm:text-5xl">{value}</strong>{" "}
      <span data-on-photo="" className="w-fit text-sm sm:text-base">{label}</span>
    </p>
  );
}

/** Cómo va el equipo y lo que conviene mirar. */
async function Overview({ user }: { user: SessionUser }) {
  const { id, role } = user;
  const [team, alerts, reviewable] = await Promise.all([
    getTeam(id),
    role === "viewer" ? null : listAlerts(id),
    role === "supervisor" ? listReviewable(id) : null,
  ]);
  const { people } = team;
  // Quien revisa también ve los días de quienes ya no están activos.
  const pending = reviewable
    ? reviewable.reduce((sum, person) => sum + person.pending, 0)
    : people.reduce((sum, person) => sum + person.toReview, 0);
  const here = people.filter(({ today }) => today === "in").length;
  const expected = people.filter(({ today }) => today !== "off").length;
  const hours = people.reduce((sum, person) => sum + person.acceptedHours, 0);
  const today = laPazDate(new Date());
  const yesterday = addDays(today, -1);
  const alertList = alerts && (people.length > 0 || alerts.length > 0) && (
    <AlertList people={alerts} href={({ internId, alerts }) => {
      if (role === "supervisor") return `/revision/${internId}`;
      // Un informe que incluya los días de los avisos.
      const from = alerts.flatMap((alert) => alert.dates).sort()[0];
      const year = addDays(from, 365);
      return `/informes/${internId}?${toQuery({ from, to: year < yesterday ? year : yesterday })}`;
    }} />
  );

  return (
    <AppShell user={user} title={greet(user)} summary={(people.length > 0 || pending > 0) && (
      <div className="mt-8 flex max-w-6xl flex-wrap items-end justify-between gap-x-12 gap-y-6 sm:mt-12">
        <div className="flex flex-wrap gap-x-10 gap-y-5 sm:gap-x-14">
          <Figure value={expected ? `${here} de ${expected}` : "0"} label="están ahora" />
          <Figure value={String(pending)} label={pending === 1 ? "día por revisar" : "días por revisar"} />
          <Figure value={`${hours} h`} label={`aceptadas en ${monthName(today.slice(0, 7))}`} />
        </div>
        {role === "supervisor" && pending > 0 && (
          <Link href="/revision" className={buttonVariants({ variant: "sun", className: "h-12 px-7 text-base max-sm:w-full" })}>Revisar días</Link>
        )}
      </div>
    )}>
      <div className="grid gap-12">
        {people.length > 0 ? <TeamBoard team={team} byArea={role === "admin"} alerts={alertList} /> : (
          <>
            {alertList}
            {role !== "admin" && pending === 0 && <p className="max-w-prose text-lg">{await explainEmpty(id)}</p>}
          </>
        )}
        {role === "admin" && people.length === 0 && (
          <ul className="divide-y border-y">
            {SECTIONS.map(([href, label, description]) => (
              <li key={href}>
                <Link href={href} className="grid gap-1 rounded-lg px-3 py-5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring">
                  <span className="text-lg font-semibold">{label}</span>
                  <span className="text-muted-foreground">{description}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {role === "supervisor" && <p className="max-w-prose text-muted-foreground">{HOW_TO_SCAN}</p>}
      </div>
    </AppShell>
  );
}

async function InternHome({ user, month }: { user: SessionUser; month: string }) {
  const [home, unread, weather] = await Promise.all([loadHome(user.id), needsNotice(user.id), getWeather()]);
  const notice = unread && <NoticeCard />;
  return (
    <AppShell user={user} hero={
      <main className="flex-1">
        {home ? <MarkPanel initial={home} name={user.name} weather={weather} notice={notice} /> : (
          <InternHero name={user.name} now={new Date().getTime()} weather={weather}>
            <div className="grid max-w-xl gap-4">
              {notice}
              <p className="rounded-lg bg-[#101a4a]/90 px-5 py-4 text-lg">
                Faltan datos en tu cuenta. Pide al administrador que los complete.
              </p>
            </div>
          </InternHero>
        )}
        {home && <InternBoard userId={user.id} month={month} questions={home.questions} />}
        {!unread && <div className="px-5 pb-10 sm:px-10"><NoticeLink /></div>}
      </main>
    } />
  );
}
