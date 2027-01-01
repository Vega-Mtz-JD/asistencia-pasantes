"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

const STILL = "(prefers-reduced-motion: reduce)";
const subscribe = (change: () => void) => {
  const query = window.matchMedia(STILL);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
};

/** Lluvia suave en un solo lienzo. Se detiene fuera de la vista o con la pestaña oculta. */
export function Rain() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useSyncExternalStore(subscribe, () => window.matchMedia(STILL).matches, () => true);

  useEffect(() => {
    const element = canvas.current;
    const pen = element?.getContext("2d");
    if (!element || !pen) return;
    const drops = Array.from({ length: window.innerWidth < 800 ? 70 : 150 }, () => ({
      x: Math.random(), y: Math.random(), near: 0.45 + Math.random() * 0.55,
    }));
    let frame = 0, last = 0, seen = true;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const { clientWidth: width, clientHeight: height } = element;
      if (element.width !== width || element.height !== height) Object.assign(element, { width, height });
      const seconds = Math.min(40, now - last) / 1000;
      last = now;
      pen.clearRect(0, 0, width, height);
      for (const drop of drops) {
        drop.y += seconds * 1.15 * drop.near;
        if (drop.y > 1.05) Object.assign(drop, { x: Math.random(), y: -0.05 });
        const x = (drop.x * 1.1 - drop.y * 0.05) * width, y = drop.y * height, length = 20 * drop.near;
        pen.strokeStyle = `rgba(225, 235, 250, ${0.34 * drop.near})`;
        pen.beginPath();
        pen.moveTo(x, y);
        pen.lineTo(x - length * 0.1, y + length);
        pen.stroke();
      }
    };
    const update = () => {
      cancelAnimationFrame(frame);
      if (seen && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const observer = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting;
      update();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", update);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [still]);

  return still ? null : <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />;
}
