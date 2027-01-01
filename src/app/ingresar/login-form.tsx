"use client";

import { createAuthClient } from "better-auth/react";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";

const { signIn } = createAuthClient();

const messageFor = (status: number) => {
  if (status === 429) return "Demasiados intentos. Espera un minuto y vuelve a probar.";
  if (status === 400 || status === 401) return "Correo o contraseña incorrectos.";
  return "Algo falló de nuestro lado. Vuelve a probar en un momento.";
};

const field =
  "h-13 w-full rounded-lg border border-input bg-card px-3.5 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring";

const noSubscription = () => () => {};

export function LoginForm({ destination }: { destination: string }) {
  const router = useRouter();
  // Falso hasta que carga el código: antes de eso el botón no podría ingresar.
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(async () => {
      setError(undefined);
      try {
        const result = await signIn.email({
          email: String(data.get("email")),
          password: String(data.get("password")),
        });
        if (result.error) setError(messageFor(result.error.status));
        else {
          router.replace(destination);
          // Descarta pantallas guardadas de una sesión anterior.
          router.refresh();
        }
      } catch {
        setError("No se pudo conectar. Revisa tu internet y vuelve a probar.");
      }
    });
  }

  return (
    <form onSubmit={submit} method="post" className="grid w-full max-w-sm gap-4">
      <label className="grid gap-1.5 font-medium">
        Correo
        {/* type="text": el navegador rechazaría espacios que nosotros sí limpiamos. */}
        <input name="email" type="text" inputMode="email" autoComplete="username"
          autoCapitalize="none" spellCheck={false} required className={field} />
      </label>
      <label className="grid gap-1.5 font-medium">
        Contraseña
        <input name="password" type="password" autoComplete="current-password" required className={field} />
      </label>
      {error && (
        <p role="alert" className="font-medium text-destructive">{error}</p>
      )}
      <button type="submit" disabled={pending || !ready}
        className="h-13 rounded-lg bg-primary font-semibold text-primary-foreground outline-none transition-transform focus-visible:ring-3 focus-visible:ring-ring active:scale-[0.98] disabled:opacity-70">
        {pending ? "Ingresando…" : "Ingresar"}
      </button>
    </form>
  );
}
