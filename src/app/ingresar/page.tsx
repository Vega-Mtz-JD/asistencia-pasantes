import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Sky } from "@/components/sky";
import { laPazHour } from "@/lib/time";
import { auth } from "@/server/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Ingresar" };

export default async function LoginPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user.active) redirect("/inicio");

  return (
    <main className="relative isolate flex flex-1 flex-col gap-8 overflow-hidden px-6 py-10 text-white sm:px-16 sm:py-16">
      <Sky initialHour={laPazHour(new Date())} />
      <h1 className="max-w-[12ch] text-5xl leading-[1.05] font-light tracking-tight text-balance sm:text-7xl">
        Tu jornada, al día
      </h1>
      <LoginForm />
    </main>
  );
}
