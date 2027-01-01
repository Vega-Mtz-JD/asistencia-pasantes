/** Fondos del Illimani. Los prepara scripts/fondos.mjs. */
export const SCENES = ["amanecer", "dia", "tarde", "atardecer", "noche", "nublado", "lluvia", "lluvia-noche"] as const;
export type SceneId = (typeof SCENES)[number];
export type Weather = "clear" | "cloudy" | "rain";

/** Desde qué hora se ve cada fondo. Antes del primero es de noche. */
const STARTS: [hour: number, scene: SceneId][] = [
  [5.5, "amanecer"], [7.5, "dia"], [15.5, "tarde"], [17.75, "atardecer"], [19, "noche"],
];

/** El fondo para una hora de La Paz, de 0 a 24. */
export function sceneAt(hour: number, weather: Weather = "clear"): SceneId {
  const scene = STARTS.findLast(([start]) => hour >= start)?.[1] ?? "noche";
  if (weather === "rain") return scene === "noche" ? "lluvia-noche" : "lluvia";
  return weather === "cloudy" && scene !== "noche" ? "nublado" : scene;
}

export type Scene = {
  sky: string;
  front: string;
  skySmall: string;
  frontSmall: string;
  /** Color del menú. */
  tint: string;
  /** Opacidad del velo que va sobre el cielo, para que el texto blanco se lea. */
  veil: number;
  /** Arriba y horizonte: lo que se ve mientras carga la imagen, o si falla. */
  gradient: [string, string];
};

const scene = (id: SceneId, tint: string, veil: number, gradient: [string, string]): Scene => ({
  sky: `/fondos/${id}-cielo.webp`, front: `/fondos/${id}-montana.webp`,
  skySmall: `/fondos/${id}-cielo-1200.webp`, frontSmall: `/fondos/${id}-montana-1200.webp`,
  tint, veil, gradient,
});

export const SCENE: Record<SceneId, Scene> = {
  amanecer: scene("amanecer", "#3a3560", 0.34, ["#a5bedd", "#cbbaae"]),
  dia: scene("dia", "#123f7c", 0.17, ["#105da6", "#5d9ad4"]),
  tarde: scene("tarde", "#2a3a5e", 0.33, ["#749cc2", "#aeb8b3"]),
  atardecer: scene("atardecer", "#40254d", 0.12, ["#5e5978", "#cb896f"]),
  noche: scene("noche", "#101d40", 0, ["#0a3765", "#3a537c"]),
  nublado: scene("nublado", "#34465a", 0.43, ["#ccd6dd", "#b6c5cd"]),
  lluvia: scene("lluvia", "#2c3c50", 0.43, ["#d6dade", "#9caab7"]),
  "lluvia-noche": scene("lluvia-noche", "#1a2233", 0, ["#1c2c40", "#32425a"]),
};
