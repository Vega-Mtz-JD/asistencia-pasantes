"use client";

import { useEffect, useState } from "react";

const RENEW = 30_000;
const LIFETIME = 60_000;

export function QrView({ name }: { name: string }) {
  const [code, setCode] = useState<{ svg: string; until: number }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stopped = false;
    let asking = false;
    let last = -Infinity;
    const renew = async () => {
      if (asking || document.hidden) return;
      asking = true;
      const asked = Date.now();
      try {
        const response = await fetch("/api/qr", { cache: "no-store", signal: AbortSignal.timeout(10_000) });
        // La sesión terminó: el servidor decide adónde ir.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        if (response.status === 401) return window.location.assign("/inicio");
        if (!response.ok) throw new Error(String(response.status));
        const { svg } = (await response.json()) as { svg: string };
        if (stopped) return;
        last = asked;
        setCode({ svg, until: asked + LIFETIME });
        setFailed(false);
      } catch {
        if (!stopped) setFailed(true);
      } finally {
        asking = false;
      }
    };
    const tick = () => {
      const now = Date.now();
      // Un código vencido solo haría perder tiempo a quien lo escanea.
      setCode((current) => (current && now >= current.until ? undefined : current));
      if (now - last >= RENEW) void renew();
    };
    tick();
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  return (
    <div className="mx-auto grid w-full max-w-sm justify-items-center gap-5 text-center">
      {/* Siempre negro sobre blanco: muchas cámaras no leen un QR invertido. */}
      <div className="grid aspect-square w-full place-items-center rounded-xl border bg-white p-2 text-[#16203f]">
        {code ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img alt="Código QR para verificar tu asistencia" className="size-full"
            src={`data:image/svg+xml,${encodeURIComponent(code.svg)}`} />
        ) : (
          <p role="status" className="max-w-[24ch] text-lg">
            {failed ? "Sin conexión. Tu QR volverá cuando regrese el internet." : "Preparando tu QR…"}
          </p>
        )}
      </div>
      <p className="text-2xl font-semibold">{name}</p>
      <p className="text-muted-foreground">
        Pide a un funcionario que lo escanee con la cámara de su celular. Cambia cada 30 segundos.
      </p>
    </div>
  );
}
