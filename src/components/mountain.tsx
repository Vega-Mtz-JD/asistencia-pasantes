"use client";

import { useEffect, useRef, useState } from "react";
import { Rain } from "@/components/rain";
import { SCENE, sceneAt, type SceneId, type Weather } from "@/lib/scene";

/** Debe coincidir con mountain.css. */
const PHONE = "(width < 50rem)";
const MINUTE = 60_000;
/** Focos de la ciudad en la foto de la noche: parte del ancho y del alto. */
const LIGHTS = [
  [0.5542, 0.7112], [0.7208, 0.6156], [0.9078, 0.7407], [0.8156, 0.7189], [0.7146, 0.7723],
  [0.6391, 0.7639], [0.262, 0.6978], [0.4953, 0.7934], [0.7797, 0.8089],
];

function Photo({ id, layer, fading }: { id: SceneId; layer: "sky" | "front"; fading: boolean }) {
  return (
    <picture className={fading ? "mountain-new" : undefined}>
      <source media={PHONE} srcSet={SCENE[id][layer === "sky" ? "skySmall" : "frontSmall"]} />
      {/* next/image no sirve aquí: son dos capas ya preparadas que deben calzar entre sí. */}
      <img src={SCENE[id][layer]} alt="" decoding="async" fetchPriority="high" />
    </picture>
  );
}

/** Resuelve cuando las dos capas de ese fondo están listas para mostrarse. */
function preload(id: SceneId) {
  const { sky, front, skySmall, frontSmall } = SCENE[id];
  return Promise.all((window.matchMedia(PHONE).matches ? [skySmall, frontSmall] : [sky, front]).map((src) => {
    const image = new Image();
    image.src = src;
    return image.decode();
  }));
}

/**
 * El Illimani según la hora y el clima. Ocupa a su contenedor, que debe ser `relative isolate`.
 * Lo que recibe dentro va entre el cielo y la montaña.
 */
export function Mountain({ hour, weather = "clear", place, children }: {
  /** Hora de La Paz según el servidor, de 0 a 24. */
  hour: number;
  weather?: Weather;
  /** Solo el inicio y el ingreso se mueven. */
  place: "home" | "login" | "strip" | "message";
  children?: React.ReactNode;
}) {
  const moves = place === "home" || place === "login";
  const root = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const behind = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);
  // El último es el que se ve; el anterior queda debajo mientras aparece.
  const [shown, setShown] = useState<SceneId[]>([sceneAt(hour, weather)]);
  const current = shown.at(-1)!;

  // Con la página abierta, cambia al llegar la hora y solo cuando la imagen ya está.
  useEffect(() => {
    const start = performance.now();
    let waiting = false;
    const check = async () => {
      const next = sceneAt((hour + (performance.now() - start) / (60 * MINUTE)) % 24, weather);
      if (waiting || next === current) return;
      waiting = true;
      // Si no hay internet, queda el fondo anterior y se prueba en un minuto.
      if (await preload(next).then(() => true, () => false)) setShown([current, next]);
      waiting = false;
    };
    const timer = setInterval(check, MINUTE);
    return () => clearInterval(timer);
  }, [hour, weather, current]);

  useEffect(() => {
    root.current?.closest<HTMLElement>("[data-shell]")?.style.setProperty("--tint", SCENE[current].tint);
  }, [current]);

  useEffect(() => {
    if (!moves) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const aim = { x: 0, y: 0 }, at = { x: 0, y: 0 };
    const move = (layer: HTMLElement | null, x: number, y: number) => {
      if (layer) layer.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    };
    const draw = () => {
      at.x += (aim.x - at.x) * 0.08;
      at.y += (aim.y - at.y) * 0.08;
      const down = Math.min(window.scrollY, root.current?.clientHeight ?? 0);
      move(sky.current, at.x * 16, down * 0.42 + at.y * 8);
      move(behind.current, at.x * -10, down * 0.62 - at.y * 6);
      move(front.current, at.x * -34, down * 0.16 - at.y * 14);
      // Se detiene al llegar: no gasta nada mientras nadie se mueve.
      frame = Math.abs(aim.x - at.x) + Math.abs(aim.y - at.y) > 0.002 ? requestAnimationFrame(draw) : 0;
    };
    const wake = () => {
      if (!frame && !still.matches) frame = requestAnimationFrame(draw);
    };
    const onPointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      aim.x = event.clientX / window.innerWidth - 0.5;
      aim.y = event.clientY / window.innerHeight - 0.5;
      wake();
    };
    const onPreference = () => {
      if (still.matches) for (const { current: layer } of [sky, behind, front]) if (layer) layer.style.transform = "";
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("scroll", wake, { passive: true });
    still.addEventListener("change", onPreference);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("scroll", wake);
      still.removeEventListener("change", onPreference);
    };
  }, [moves]);

  const { gradient, veil } = SCENE[current];
  const photos = (layer: "sky" | "front") =>
    shown.map((id, i) => <Photo key={id} id={id} layer={layer} fading={i > 0} />);
  return (
    <div ref={root} className="mountain" data-place={place} data-scene={current}
      style={{ background: `linear-gradient(${gradient[0]}, ${gradient[1]} 55%, #1d2746)` }}>
      <div ref={sky} className="mountain-layer" aria-hidden="true">
        <div className="mountain-drift absolute inset-0">{photos("sky")}</div>
        <div className="mountain-veil" style={{ opacity: veil }} />
        <div className="mountain-top" />
      </div>
      {children && <div ref={behind} className="mountain-layer">{children}</div>}
      <div ref={front} className="mountain-layer pointer-events-none" aria-hidden="true">
        {photos("front")}
        {current === "noche" && moves && (
          <div className="mountain-lights">
            {LIGHTS.map(([x, y], i) => (
              <span key={x} style={{ "--x": x, top: `${y * 100}%`, animationDelay: `${i * -1.7}s` } as React.CSSProperties} />
            ))}
          </div>
        )}
      </div>
      {weather === "rain" && moves && <Rain />}
      <div className="mountain-shade pointer-events-none" aria-hidden="true" />
    </div>
  );
}
