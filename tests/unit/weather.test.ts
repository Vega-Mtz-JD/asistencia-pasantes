import { afterEach, beforeEach, expect, test, vi } from "vitest";

const body = (weather_code: unknown, hoursOld = 0) => ({ current: { weather_code, time: Math.floor(Date.now() / 1000) - hoursOld * 3600 } });
/** El módulo recuerda la última falla: cada prueba comienza con uno nuevo. */
const load = async () => {
  vi.resetModules();
  return import("@/server/weather");
};
const stub = (answer: (url: string, init: RequestInit) => Promise<Response>) => {
  const spy = vi.fn(answer);
  vi.stubGlobal("fetch", spy);
  return spy;
};

beforeEach(() => { vi.stubEnv("WEATHER", ""); });
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test.each([
  [0, "clear"], [1, "clear"], [2, "clear"], [3, "cloudy"], [45, "cloudy"], [48, "cloudy"],
  [51, "rain"], [65, "rain"], [80, "rain"], [99, "rain"], [4, "clear"], [100, "clear"], ["61", "clear"], [null, "clear"],
])("el código %s es %s", async (code, weather) => expect((await load()).readWeather(body(code))).toBe(weather));

test.each([null, "x", {}, { current: null }])("una respuesta rara es cielo despejado: %j", async (strange) =>
  expect((await load()).readWeather(strange)).toBe("clear"));

test("un clima de hace más de una hora ya no vale: la caché lo repite si el servicio cae", async () => {
  const { readWeather } = await load();
  expect(readWeather(body(61, 0.9))).toBe("rain");
  expect(readWeather(body(61, 1.5))).toBe("clear");
  expect(readWeather({ current: { weather_code: 61 } })).toBe("clear");
});

test("pregunta por el centro de La Paz, sin datos de nadie, y guarda la respuesta media hora", async () => {
  const spy = stub(async () => Response.json(body(61)));
  expect(await (await load()).getWeather()).toBe("rain");
  const [url, init] = spy.mock.calls[0];
  expect(url).toBe("https://api.open-meteo.com/v1/forecast?latitude=-16.5&longitude=-68.15&current=weather_code&timeformat=unixtime");
  expect(init).toMatchObject({ next: { revalidate: 1800 } });
});

test.each([
  ["sin internet", async () => { throw new TypeError("fetch failed"); }],
  ["error del servicio", async () => new Response("no", { status: 500 })],
  ["respuesta que no es JSON", async () => new Response("<html>")],
])("%s: cielo despejado, y no vuelve a intentar por unos minutos", async (_, answer) => {
  const spy = stub(answer);
  const { getWeather } = await load();
  expect(await getWeather()).toBe("clear");
  expect(await getWeather()).toBe("clear");
  expect(spy).toHaveBeenCalledTimes(1);
});

test("si tarda más de 800 ms no espera", async () => {
  stub((_, { signal }) => new Promise((_, reject) => signal!.addEventListener("abort", () => reject(signal!.reason))));
  const start = performance.now();
  expect(await (await load()).getWeather()).toBe("clear");
  expect(performance.now() - start).toBeLessThan(1500);
});

test("apagado no sale a la red, y se puede fijar un clima", async () => {
  const spy = stub(async () => Response.json(body(61)));
  const { getWeather } = await load();
  vi.stubEnv("WEATHER", "off");
  expect(await getWeather()).toBe("clear");
  vi.stubEnv("WEATHER", "cloudy");
  expect(await getWeather()).toBe("cloudy");
  expect(spy).not.toHaveBeenCalled();
});
