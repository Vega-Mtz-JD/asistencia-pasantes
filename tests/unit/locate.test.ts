import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { locate } from "@/lib/locate";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const coords = { latitude: -16.5, longitude: -68.13, accuracy: 20 };
const silent = () => {};
const source = (state: string, ask: (ok: (p: unknown) => void, fail: () => void) => void) =>
  ({
    permissions: { query: async () => ({ state }) },
    geolocation: { getCurrentPosition: ask },
  }) as unknown as Parameters<typeof locate>[0];
const skip = () => new AbortController().signal;

/** Milisegundos hasta que se rinde, avanzando de a uno por segundo. */
async function secondsUntilDone(promise: Promise<unknown>) {
  let done = false;
  void promise.then(() => (done = true));
  for (let second = 0; second <= 60; second++) {
    await vi.advanceTimersByTimeAsync(0);
    if (done) return second;
    await vi.advanceTimersByTimeAsync(1000);
  }
  return Infinity;
}

test("devuelve solo latitud, longitud y precisión", async () => {
  const found = locate(source("granted", (ok) => ok({ coords: { ...coords, speed: 3 } })), skip());
  expect(await found).toEqual(coords);
});

test("con permiso dado se rinde a los 8 s, y sin responder a los 30 s", async () => {
  expect(await secondsUntilDone(locate(source("granted", silent), skip()))).toBe(8);
  expect(await secondsUntilDone(locate(source("prompt", silent), skip()))).toBe(30);
});

test("si el navegador no informa el permiso, igual espera 30 s", async () => {
  const { geolocation } = source("prompt", silent);
  expect(await secondsUntilDone(locate({ geolocation }, skip()))).toBe(30);
  const permissions = { query: () => Promise.reject(new Error("no")) } as unknown as Permissions;
  expect(await secondsUntilDone(locate({ geolocation, permissions }, skip()))).toBe(30);
});

test("denegada, sin soporte u omitida responde null enseguida", async () => {
  expect(await locate(source("denied", (_, fail) => fail()), skip())).toBeNull();
  expect(await locate({}, skip())).toBeNull();
  expect(await locate(source("prompt", silent), AbortSignal.abort())).toBeNull();
  const controller = new AbortController();
  const waiting = locate(source("prompt", silent), controller.signal);
  await vi.advanceTimersByTimeAsync(3000);
  controller.abort();
  expect(await waiting).toBeNull();
});

test("un navegador que falla al preguntar no rompe nada", async () => {
  expect(await locate(source("granted", () => { throw new Error("bloqueado"); }), skip())).toBeNull();
});
