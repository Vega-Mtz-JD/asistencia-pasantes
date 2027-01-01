import type { Position } from "./location";

const ALLOWED_WAIT = 8_000;
/** Incluye el tiempo que la persona tarda en responder al permiso. */
const ASKING_WAIT = 30_000;

/**
 * Pide la ubicación una vez. Nunca lanza y nunca espera sin límite:
 * el `timeout` del navegador no cuenta mientras el permiso está sin responder.
 */
export function locate(
  source: { geolocation?: Geolocation; permissions?: Permissions },
  skip: AbortSignal,
): Promise<Position | null> {
  const { geolocation, permissions } = source;
  if (!geolocation || skip.aborted) return Promise.resolve(null);
  return new Promise((resolve) => {
    const finish = (position: Position | null) => {
      clearTimeout(timer);
      skip.removeEventListener("abort", giveUp);
      resolve(position);
    };
    const giveUp = () => finish(null);
    let timer = setTimeout(giveUp, ASKING_WAIT);
    skip.addEventListener("abort", giveUp);

    permissions?.query({ name: "geolocation" }).then(
      ({ state }) => {
        if (state !== "granted") return;
        clearTimeout(timer);
        timer = setTimeout(giveUp, ALLOWED_WAIT);
      },
      () => {}, // Algunos navegadores no informan el permiso.
    );
    try {
      geolocation.getCurrentPosition(
        ({ coords }) =>
          finish({
            latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy,
          }),
        giveUp,
        { enableHighAccuracy: true, maximumAge: 0 },
      );
    } catch {
      giveUp();
    }
  });
}
