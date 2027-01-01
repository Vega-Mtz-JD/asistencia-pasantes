import { BlockList, isIP } from "node:net";

/** Una sola forma de escribir cada dirección, o null si no es válida. */
export function normalizeIp(text: string): string | null {
  const ip = text.trim().replace(/^::ffff:(?=\d+\.)/i, "");
  if (isIP(ip) === 4) return ip;
  if (isIP(ip) !== 6 || ip.includes("%")) return null;
  return new URL(`http://[${ip}]`).hostname.slice(1, -1);
}

/** Dirección de internet de quien pide. Con varias no se sabe cuál es cierta: null. */
export function clientIp(headers: Headers): string | null {
  return normalizeIp(headers.get("x-forwarded-for") ?? "");
}

/** Si la conexión sale de la oficina, o null si no hay cómo saberlo. Es una pista, no una prueba. */
export function isOfficeNetwork(ip: string | null, networks: string[]): boolean | null {
  if (!ip || networks.length === 0) return null;
  const office = new BlockList();
  for (const network of networks)
    // En IPv6 cada equipo tiene su dirección; el bloque /64 es el de la conexión.
    if (isIP(network) === 6) office.addSubnet(network, 64, "ipv6");
    else office.addAddress(network);
  return office.check(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");
}
