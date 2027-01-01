import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CreditsLink, NoticeLink } from "@/components/notice-link";
import { LiveClock } from "@/components/live-clock";
import { Mountain } from "@/components/mountain";
import { formatDay, greetingAt, laPazDate, laPazHour } from "@/lib/time";
import { auth } from "@/server/auth";
import { landing } from "@/server/qr";
import { getWeather } from "@/server/weather";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Ingresar" };

export default async function LoginPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  // Quien escaneó un QR sin haber ingresado vuelve a ese pasante.
  const destination = await landing();
  if (session?.user.active) redirect(destination);

  const now = new Date();
  const hour = laPazHour(now);
  return (
    <main className="grid flex-1 grid-rows-[minmax(17rem,44svh)_1fr] lg:grid-cols-[minmax(0,1fr)_28rem] lg:grid-rows-1">
      <div className="relative isolate flex flex-col justify-between overflow-hidden px-5 py-6 text-white sm:px-10 sm:py-10">
        <Mountain place="login" hour={hour} weather={await getWeather()}>
          <LiveClock now={now.getTime()} className="top-[21%] sm:top-[14%]" />
        </Mountain>
        <p data-on-photo="" className="text-lg font-semibold [font-stretch:112%]">Asistencia de pasantes</p>
        <p data-on-photo="" className="w-fit text-lg first-letter:uppercase">{formatDay(laPazDate(now))}</p>
      </div>
      <div className="grid content-start gap-6 px-5 py-8 sm:px-10 lg:content-center">
        <div className="grid gap-2">
          <h1 className="text-3xl font-semibold">{greetingAt(hour)}</h1>
          <p className="text-muted-foreground">Ingresa con tu cuenta.</p>
        </div>
        <LoginForm destination={destination} />
        <div className="flex flex-wrap gap-x-6 gap-y-4">
          <NoticeLink />
          <CreditsLink />
        </div>
      </div>
    </main>
  );
}
