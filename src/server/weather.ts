import type { Weather } from "@/lib/scene";

// El centro de La Paz, no la oficina. No se envía ningún dato de las personas.
const ENDPOINT = "https://api.open-meteo.com/v1/forecast?latitude=-16.5&longitude=-68.15&current=weather_code&timeformat=unixtime";
const PATIENCE = 800;
const KEEP = 30 * 60;
/** La caché repite lo último que supo si el servicio no responde: pasada una hora, ya no vale. */
const FRESH = 60 * 60_000;
/** Tras una falla no se insiste: cada página esperaría de nuevo. */
const REST = 5 * 60_000;
const FIXED: Weather[] = ["clear", "cloudy", "rain"];

let restUntil = 0;

/** El clima según los códigos de la Organización Meteorológica Mundial. Lo que no entiende es despejado. */
export function readWeather(body: unknown): Weather {
  const { weather_code: code, time } = (body as { current?: { weather_code?: unknown; time?: unknown } | null } | null)?.current ?? {};
  if (typeof code !== "number" || typeof time !== "number" || Date.now() - time * 1000 > FRESH) return "clear";
  if (code === 3 || code === 45 || code === 48) return "cloudy";
  return code >= 51 && code <= 99 ? "rain" : "clear";
}

/**
 * El clima de La Paz ahora, para elegir el fondo. Nunca lanza ni demora la página.
 * WEATHER=off lo apaga; clear, cloudy o rain lo dejan fijo.
 */
export async function getWeather(): Promise<Weather> {
  const setting = process.env.WEATHER;
  if (setting) return FIXED.find((weather) => weather === setting) ?? "clear";
  if (Date.now() < restUntil) return "clear";
  try {
    const response = await fetch(ENDPOINT, { next: { revalidate: KEEP }, signal: AbortSignal.timeout(PATIENCE) });
    if (!response.ok) throw new Error(`Open-Meteo: ${response.status}`);
    return readWeather(await response.json());
  } catch {
    restUntil = Date.now() + REST;
    return "clear";
  }
}
