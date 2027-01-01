import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NoticeLink } from "@/components/notice-link";
import { Sky } from "@/components/sky";
import { laPazHour } from "@/lib/time";
import { auth } from "@/server/auth";
import { landing } from "@/server/qr";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Ingresar" };

export default async function LoginPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  // Quien escaneó un QR sin haber ingresado vuelve a ese pasante.
  const destination = await landing();
  if (session?.user.active) redirect(destination);

  return (
    <main className="relative isolate flex flex-1 flex-col gap-8 overflow-hidden px-6 py-10 text-white sm:px-16 sm:py-16">
      <Sky initialHour={laPazHour(new Date())} />
      <h1 className="max-w-[12ch] text-5xl leading-[1.05] font-light tracking-tight text-balance sm:text-7xl">
        Tu jornada, al día
      </h1>
      <LoginForm destination={destination} />
      <NoticeLink />
    </main>
  );
}
