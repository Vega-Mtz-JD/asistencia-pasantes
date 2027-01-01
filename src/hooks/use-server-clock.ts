import { useEffect, useState } from "react";

/** La hora del servidor, en milisegundos. El equipo solo aporta el tiempo transcurrido. */
export function useServerClock(serverNow: number): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const start = performance.now();
    const tick = () => setNow(serverNow + performance.now() - start);
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [serverNow]);
  return now;
}
