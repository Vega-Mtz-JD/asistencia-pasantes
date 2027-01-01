"use client";

import { useEffect, useRef } from "react";
import { css, HORIZON, mix, skyColors, STRIP_MOUNTAIN, STRIP_VEIL, veilColor, VEIL, type RGB } from "@/lib/sky";
import { cn } from "@/lib/utils";

// Puntos del Illimani: posición horizontal y altura, ambas de 0 a 1.
const ILLIMANI: [number, number][] = [
  [0, 0.3], [0.12, 0.42], [0.22, 0.36], [0.34, 0.63], [0.41, 0.84], [0.45, 0.74],
  [0.53, 0.98], [0.59, 0.8], [0.67, 0.9], [0.78, 0.52], [0.88, 0.4], [1, 0.28],
];

// Al azar pero siempre iguales: el cielo no cambia entre visitas.
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
const random = seeded(3640);
const STARS = Array.from({ length: 130 }, () => ({
  x: random(),
  y: random() * 0.65,
  size: 1 + random() * 1.4,
  phase: random() * 6,
}));

const clamp = (value: number) => Math.max(0, Math.min(1, value));

function paint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  hour: number,
  seconds: number,
  strip: boolean,
) {
  const { top, bottom } = skyColors(hour);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, css(top));
  sky.addColorStop(HORIZON, css(bottom));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const night = clamp(Math.max(6.2 - hour, hour - 18.6) / 1.2);
  if (night > 0)
    for (const star of STARS) {
      ctx.fillStyle = `rgba(255, 255, 255, ${night * (0.55 + 0.4 * Math.sin(seconds + star.phase))})`;
      ctx.fillRect(star.x * w, star.y * h, star.size, star.size);
    }

  // El velo oscurece la zona del texto y se desvanece antes de la montaña.
  if (!strip) {
    const veil = ctx.createLinearGradient(0, 0, 0, h);
    veil.addColorStop(0, veilColor(VEIL));
    veil.addColorStop(0.5, veilColor(VEIL));
    veil.addColorStop(0.72, veilColor(0));
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, w, h);
  }

  // El sol sale a las 6:00 y se pone a las 18:36. Recorre la zona sin texto:
  // la mitad derecha en pantallas anchas y la parte baja en las angostas.
  const day = (hour - 6) / 12.6;
  if (day > -0.05 && day < 1.05) {
    const narrow = w < 640;
    const x = w * (narrow ? 0.08 + 0.84 * day : 0.5 + 0.44 * day);
    const y = h * (0.82 - (narrow ? 0.18 : 0.62) * Math.sin(Math.PI * clamp(day)));
    const sun = ctx.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.34);
    sun.addColorStop(0, "rgba(255, 250, 235, 1)");
    sun.addColorStop(0.06, "rgba(255, 214, 170, 0.5)");
    sun.addColorStop(0.35, "rgba(255, 150, 130, 0.16)");
    sun.addColorStop(1, "rgba(255, 130, 120, 0)");
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
  }

  const base = h * 0.98;
  // En pantallas angostas se baja, para que la montaña no quede puntiaguda.
  const height = Math.min(h * 0.36, w * 0.5);
  const white: RGB = [255, 255, 255];
  const snow = ctx.createLinearGradient(0, base - height, 0, base);
  snow.addColorStop(0, css(mix(white, bottom, 0.15 + night * 0.5)));
  snow.addColorStop(0.42, css(mix([196, 212, 240], bottom, 0.35 + night * 0.4)));
  snow.addColorStop(0.6, css(mix([62, 80, 140], top, 0.4)));
  snow.addColorStop(1, css(mix([30, 42, 98], top, 0.4)));
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (const [x, y] of ILLIMANI) ctx.lineTo(x * w, base - y * height);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = snow;
  ctx.globalAlpha = strip ? STRIP_MOUNTAIN : 1;
  ctx.fill();
  ctx.globalAlpha = 1;

  // En la franja el título queda sobre la montaña: el velo la cubre también.
  if (strip) {
    const veil = ctx.createLinearGradient(0, 0, 0, h);
    veil.addColorStop(0, veilColor(VEIL));
    veil.addColorStop(0.5, veilColor(STRIP_VEIL));
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let i = 0; i <= 60; i++) {
    const u = i / 60;
    ctx.lineTo(u * w, h * (0.9 - 0.035 * Math.sin(u * 7 + 1) - 0.018 * Math.sin(u * 19)));
  }
  ctx.lineTo(w, h);
  ctx.fillStyle = css(mix([24, 32, 82], top, 0.25));
  ctx.fill();
}

/** Fondo decorativo. Ocupa a su contenedor, que debe tener position: relative. */
export function Sky({
  initialHour,
  strip = false,
  className,
}: {
  initialHour: number;
  /** Encabezado bajo de las pantallas de trabajo. */
  strip?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const start = performance.now();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = -Infinity;

    const hourNow = () => (initialHour + (performance.now() - start) / 3_600_000) % 24;
    const draw = () => {
      const { width, height } = canvas.getBoundingClientRect();
      paint(ctx, width, height, hourNow(), still.matches ? 0 : performance.now() / 1000, strip);
    };
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    };
    // De día solo cambia una vez por minuto; de noche titilan las estrellas.
    const loop = (now: number) => {
      const hour = hourNow();
      const night = hour < 6.2 || hour > 18.6;
      if (now - last > (night && !still.matches ? 60 : 60_000)) {
        last = now;
        draw();
      }
      frame = requestAnimationFrame(loop);
    };
    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) {
        last = -Infinity;
        frame = requestAnimationFrame(loop);
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [initialHour, strip]);

  const { top, bottom } = skyColors(initialHour);
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={cn("absolute inset-0 -z-10 size-full", className)}
      // Mismo degradado antes de que cargue el código, para que no parpadee.
      style={{ background: `linear-gradient(${css(top)}, ${css(bottom)} ${HORIZON * 100}%)` }}
    />
  );
}
