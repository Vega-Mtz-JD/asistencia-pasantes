import Link from "next/link";
import { Mountain } from "@/components/mountain";
import { laPazHour } from "@/lib/time";
import { getSessionUser } from "@/server/guard";
import { getWeather } from "@/server/weather";

/** Marco de las páginas que se leen también sin sesión. */
export async function PublicPage({ title, children }: { title: string; children: React.ReactNode }) {
  const user = await getSessionUser();
  return (
    <>
      <header className="relative isolate overflow-hidden px-5 pt-10 pb-10 text-white sm:px-10 sm:pt-14">
        <Mountain place="strip" hour={laPazHour(new Date())} weather={await getWeather()} />
        <h1 data-on-photo="large" className="mx-auto max-w-5xl text-3xl font-semibold text-balance sm:text-4xl">{title}</h1>
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 content-start gap-8 px-5 py-8 sm:px-10">
        {children}
        <Link href={user?.active ? "/inicio" : "/ingresar"}
          className="w-fit font-semibold text-primary underline underline-offset-4">
          Volver
        </Link>
      </main>
    </>
  );
}
