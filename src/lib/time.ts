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
