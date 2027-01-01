export const TIME_ZONE = "America/La_Paz";

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

// en-CA escribe las fechas como AAAA-MM-DD.
const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Hora de La Paz entre 0 y 24, con decimales: 8.5 son las 08:30. */
export function laPazHour(date: Date): number {
  const [hours, minutes, seconds] = clock.format(date).split(":").map(Number);
  return hours + minutes / 60 + seconds / 3600;
}

/** Fecha de La Paz como AAAA-MM-DD. */
export function laPazDate(date: Date): string {
  return calendar.format(date);
}

/** Hora de La Paz como HH:MM. */
export function laPazTime(date: Date): string {
  return clock.format(date).slice(0, 5);
}

/** Suma días a una fecha AAAA-MM-DD. En UTC, porque una fecha sola no tiene zona horaria. */
export function addDays(date: string, days: number): string {
  const day = new Date(date);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** Día de la semana de una fecha AAAA-MM-DD: 1 es lunes y 7 es domingo. */
export const weekdayOf = (date: string): number => new Date(date).getUTCDay() || 7;

// Las fechas solas se escriben en UTC para que no cambien de día.
const dayParts = new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** AAAA-MM-DD como "viernes 8 de enero". */
export const formatDay = (date: string): string => dayParts.format(new Date(date)).replace(",", "");

const longDate = new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** AAAA-MM-DD como "8 de enero de 2027". */
export const formatDate = (date: string): string => longDate.format(new Date(date));

/** El saludo para una hora de La Paz, de 0 a 24. */
export const greetingAt = (hour: number) =>
  hour < 5 || hour >= 19 ? "Buenas noches" : hour < 12 ? "Buenos días" : "Buenas tardes";
