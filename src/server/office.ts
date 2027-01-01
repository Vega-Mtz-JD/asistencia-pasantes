import { eq } from "drizzle-orm";
import { db } from "@/db";
import { office } from "@/db/schema";
import { parseCoordinates, type OfficePoint } from "@/lib/location";
import { logAudit } from "./audit";
import { UserError } from "./errors";
import { normalizeIp } from "./request-info";

export type Office = OfficePoint & { networks: string[] };

const columns = {
  latitude: office.latitude, longitude: office.longitude,
  radiusMeters: office.radiusMeters, networks: office.networks,
};

export async function getOffice(): Promise<Office | null> {
  const [row] = await db.select(columns).from(office);
  return row ?? null;
}

export async function saveOffice(
  actorId: string,
  input: { coordinates: string; radiusMeters: number; networks: string[] },
): Promise<void> {
  const point = parseCoordinates(input.coordinates);
  if (!point)
    throw new UserError("Pega las coordenadas como aparecen en el mapa: -16.5, -68.13");
  const { radiusMeters } = input;
  if (!Number.isInteger(radiusMeters) || radiusMeters < 30 || radiusMeters > 1000)
    throw new UserError("El radio va de 30 a 1000 metros.");
  const networks = input.networks.filter((network) => network.trim()).map(normalizeIp);
  if (!networks.every((network) => network !== null))
    throw new UserError("Esa dirección de internet no es válida.");

  const after: Office = { ...point, radiusMeters, networks: [...new Set(networks)] };
  await db.transaction(async (tx) => {
    const [before] = await tx.select(columns).from(office).where(eq(office.id, 1)).for("update");
    await tx.insert(office).values(after).onConflictDoUpdate({ target: office.id, set: after });
    await logAudit(tx, {
      actorId, action: "office.save", entity: "office", entityId: "1", before, after,
    });
  });
}
