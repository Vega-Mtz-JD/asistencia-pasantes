export const LOCATION_RESULTS = ["office", "far", "imprecise", "none"] as const;
export type LocationResult = (typeof LOCATION_RESULTS)[number];

export const LOCATION_LABELS: Record<LocationResult, string> = {
  office: "en oficina",
  far: "lejos",
  imprecise: "ubicación imprecisa",
  none: "sin ubicación",
};

export type Position = { latitude: number; longitude: number; accuracy: number };
export type OfficePoint = { latitude: number; longitude: number; radiusMeters: number };

const EARTH_RADIUS = 6_371_000;
/** Con un margen mayor, estar "dentro del radio" ya no dice nada. */
const USEFUL_ACCURACY = 150;

type Point = { latitude: number; longitude: number };

/** Metros en línea recta sobre la Tierra (fórmula del haversine). */
function distanceBetween(a: Point, b: Point): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Resume la ubicación de una marca. Las coordenadas no salen de aquí. */
export function locateMark(
  office: OfficePoint,
  position: Position | null,
): { result: LocationResult; distanceMeters: number | null; accuracyMeters: number | null } {
  if (!position) return { result: "none", distanceMeters: null, accuracyMeters: null };
  const distance = distanceBetween(office, position);
  const { accuracy } = position;
  let result: LocationResult = "imprecise";
  if (distance - accuracy > office.radiusMeters) result = "far";
  else if (distance <= office.radiusMeters && accuracy <= USEFUL_ACCURACY) result = "office";
  return {
    result,
    distanceMeters: Math.round(distance / 10) * 10,
    accuracyMeters: Math.round(Math.min(accuracy, 1_000_000)),
  };
}

const COORDINATES = /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/;

/** Lee "-16.5, -68.13", que es como lo copian los mapas. */
export function parseCoordinates(text: string): Point | null {
  const match = COORDINATES.exec(text.trim());
  if (!match) return null;
  const [latitude, longitude] = [Number(match[1]), Number(match[2])];
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

/** Lo que se sabe del lugar de una marca: "en oficina, red de oficina". Vacío si nada. */
export const describePlace = (mark: { location: LocationResult | null; officeNetwork: boolean | null }): string =>
  [mark.location && LOCATION_LABELS[mark.location], mark.officeNetwork && "red de oficina"]
    .filter(Boolean).join(", ");
