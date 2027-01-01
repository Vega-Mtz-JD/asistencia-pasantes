import { Mountain } from "@/components/mountain";

/** Una página suelta con el Illimani de fondo: una frase y qué hacer. */
export function MessagePage({ title, hour, children }: { title: string; /** Hora de La Paz. */ hour: number; children: React.ReactNode }) {
  return (
    <main className="relative isolate flex min-h-dvh flex-1 flex-col justify-end overflow-hidden px-5 py-10 text-white sm:px-10 sm:py-14">
      <Mountain place="message" hour={hour} />
      <div className="grid max-w-xl gap-4">
        <h1 data-on-photo="large" className="text-4xl font-semibold text-balance sm:text-5xl">{title}</h1>
        {children}
      </div>
    </main>
  );
}
