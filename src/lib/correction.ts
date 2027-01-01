/** Cómo debió quedar un día: tramos en orden, con horas HH:MM. */
export type Proposed = { start: string; end: string | null }[];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const MAX_SEGMENTS = 6;

/** Primer problema del día propuesto, o null si se puede enviar. `described`: cambió lo que hizo. */
export function validateProposed(
  proposed: Proposed, current: Proposed, { described = false }: { described?: boolean } = {},
): string | null {
  if (!proposed.length && !current.length) return "Escribe las horas de ese día.";
  if (proposed.length > MAX_SEGMENTS) return `Usa como máximo ${MAX_SEGMENTS} tramos.`;
  for (const [i, { start, end }] of proposed.entries()) {
    if (!TIME.test(start) || (end !== null && !TIME.test(end))) return "Escribe todas las horas.";
    if (end === null && i < proposed.length - 1) return "Solo el último tramo puede quedar sin salida.";
    if (end !== null && end <= start) return "La salida debe ser después de la llegada.";
    if (i > 0 && start <= proposed[i - 1].end!) return "Cada tramo debe empezar después de que termina el anterior.";
  }
  const same = proposed.length === current.length
    && proposed.every(({ start, end }, i) => start === current[i].start && end === current[i].end);
  return same && !described ? "No cambiaste nada." : null;
}
