import { describePlace } from "@/lib/location";
import { laPazTime } from "@/lib/time";
import { describeSegment, formatDuration, KIND_LABELS } from "@/lib/workday";
import type { ReviewDay } from "@/server/review";

/** Lo que se sabe de un día: horas, horario, lugar, quién verificó y qué escribió el pasante. */
export function DayFacts({ day }: { day: ReviewDay }) {
  const known = day.marks
    .map((mark) => ({
      at: `${KIND_LABELS[mark.kind]} ${laPazTime(mark.at)}`,
      detail: [describePlace(mark), mark.verifiedBy.length > 0 && `verificó ${mark.verifiedBy.join(", ")}`]
        .filter(Boolean).join(", "),
    }))
    .filter((mark) => mark.detail);
  return (
    <div className="grid gap-1">
      <p className="text-lg font-medium tabular-nums">
        {day.segments.length ? day.segments.map(describeSegment).join(", ") : "Sin registro"}
        {day.minutes > 0 && <span className="font-normal"> ({formatDuration(day.minutes)})</span>}
      </p>
      <p className="text-sm text-muted-foreground tabular-nums">
        {day.schedule.length
          ? `Horario: ${day.schedule.map(({ startTime, endTime }) => `${startTime} a ${endTime}`).join(", ")}`
          : "Fuera de su horario"}
        {day.corrected && ". Corregido"}
      </p>
      {known.map((mark) => (
        <p key={mark.at} className="text-sm text-muted-foreground tabular-nums">{mark.at}: {mark.detail}</p>
      ))}
      {day.description && <p className="max-w-prose break-words whitespace-pre-line">{day.description}</p>}
    </div>
  );
}
