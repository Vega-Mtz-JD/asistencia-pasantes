import { laPazDate } from "./time";

const MONTH = /^20\d\d-(0[1-9]|1[0-2])$/;
const format = new Intl.DateTimeFormat("es-BO", { month: "long", year: "numeric", timeZone: "UTC" });

/** "enero de 2027" para 2027-01. */
export const monthName = (month: string): string => format.format(new Date(`${month}-01`));

export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
}

export const currentMonth = (): string => laPazDate(new Date()).slice(0, 7);

/** El mes de la dirección, o el actual si es inválido o todavía no llega. */
export function readMonth(value: string | string[] | undefined): string {
  const current = currentMonth();
  return typeof value === "string" && MONTH.test(value) && value < current ? value : current;
}
