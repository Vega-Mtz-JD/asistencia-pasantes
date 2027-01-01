import { isClosed } from "./day";
import { dayFigures, type ReportDay } from "./report";
import { addDays, formatDay } from "./time";

/** Del que más importa al que menos. */
export const ALERT_KINDS = ["shared-device", "overdue", "no-record", "missing-exit", "far", "late"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

/** Algo que merece una mirada. Es una pista, no una acusación. */
export type Alert = {
  kind: AlertKind;
  dates: string[];
  /** Con quiénes compartió el dispositivo y cuántos de esos días. */
  with?: { name: string; days: number }[];
};

export type AlertDay = ReportDay & {
  /** Alguna marca quedó lejos de la oficina. */
  far: boolean;
  /** Nombres de otros pasantes que marcaron ese día desde el mismo dispositivo. */
  sharedWith: string[];
};

const OVERDUE_DAYS = 7;

/** Un aviso por tipo, solo de días sin cerrar: al revisarlos desaparecen. Recibe los días en orden. */
export function alertsOf(days: AlertDay[], today: string): Alert[] {
  const open = days.filter((day) => !isClosed(day.status)).map((day) => ({ ...day, ...dayFigures(day) }));
  const datesWhere = (test: (day: (typeof open)[number]) => boolean) => open.filter(test).map((day) => day.date);
  const shared = open.filter((day) => day.sharedWith.length > 0);
  const oldest = open[0]?.date;
  const found: Record<AlertKind, string[]> = {
    "shared-device": shared.map((day) => day.date),
    overdue: oldest && addDays(oldest, OVERDUE_DAYS) < today ? [oldest] : [],
    "no-record": datesWhere((day) => day.kind === "unrecorded"),
    "missing-exit": datesWhere((day) => day.missingExit),
    far: datesWhere((day) => day.far),
    late: datesWhere((day) => day.lateMinutes > 0),
  };
  return ALERT_KINDS.filter((kind) => found[kind].length > 0).map((kind) => ({
    kind, dates: found[kind],
    ...(kind === "shared-device" && { with: countNames(shared) }),
  }));
}

function countNames(days: AlertDay[]): { name: string; days: number }[] {
  const counts = new Map<string, number>();
  for (const name of days.flatMap((day) => day.sharedWith)) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, days]) => ({ name, days }));
}

const list = new Intl.ListFormat("es", { type: "conjunction" });

export function describeAlert({ kind, dates, with: others = [] }: Alert): string {
  const one = dates.length === 1;
  const when = one ? `el ${formatDay(dates[0])}` : `${dates.length} días`;
  switch (kind) {
    case "shared-device": {
      // Si no fue todos los días con las mismas personas, se dice cuántos con cada una.
      const mixed = others.some(({ days }) => days !== dates.length);
      const names = others.map(({ name, days }) =>
        mixed ? `${name} (${days === 1 ? "1 día" : `${days} días`})` : name);
      return `Marcó con el mismo celular o computadora que ${list.format(names)}${mixed ? "" : ` ${when}`}. Puede ser prestado.`;
    }
    case "overdue": return `Tiene días por revisar desde ${when}.`;
    case "no-record": return `Sin registro ${when}.`;
    case "missing-exit": return `Sin salida marcada ${when}.`;
    case "far": return `Marcó lejos de la oficina ${when}.`;
    case "late": return `Llegó después de su horario ${when}.`;
  }
}
