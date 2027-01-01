/** Un tramo de trabajo. `weekday` va de 1 (lunes) a 7 (domingo); las horas son HH:MM. */
export type ScheduleBlock = { weekday: number; startTime: string; endTime: string };

export const WEEKDAYS = [
  "lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo",
] as const;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Orden de la semana. Las horas HH:MM se comparan bien como texto. */
export const sortSchedule = (blocks: ScheduleBlock[]) =>
  [...blocks].sort((a, b) => a.weekday - b.weekday || a.startTime.localeCompare(b.startTime));

/** Mensaje de error para mostrar, o null si el horario sirve. */
export function validateSchedule(blocks: ScheduleBlock[]): string | null {
  if (blocks.length === 0) return "Agrega al menos un día.";
  const sorted = sortSchedule(blocks);
  for (const { weekday, startTime, endTime } of sorted) {
    if (!WEEKDAYS[weekday - 1] || !TIME.test(startTime) || !TIME.test(endTime))
      return "Revisa los días y las horas del horario.";
    if (endTime <= startTime) return "La salida debe ser después de la entrada.";
  }
  const crossed = sorted.find(
    (block, i) => i > 0 && sorted[i - 1].weekday === block.weekday && sorted[i - 1].endTime > block.startTime,
  );
  return crossed ? `Hay dos horarios que se cruzan el ${WEEKDAYS[crossed.weekday - 1]}.` : null;
}
