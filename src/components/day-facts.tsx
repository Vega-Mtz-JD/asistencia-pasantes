import { awaitsCorrection, REASON_LABELS } from "@/lib/day";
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
        {day.holiday ? `Feriado: ${day.holiday}` : day.schedule.length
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

/** La última pregunta o decisión que dejó escrita un supervisor, y la respuesta. */
export function LastReview({ day }: { day: ReviewDay }) {
  const review = day.lastReview;
  const rejected = day.correction?.status === "rejected" ? day.correction : null;
  return (
    <>
      {review && (review.reason || review.comment) && (
        <div className="grid gap-1 border-l-2 pl-3">
          <p className="break-words whitespace-pre-line">
            <span className="text-muted-foreground">{review.by}: </span>
            {[review.reason && review.reason !== "other" && REASON_LABELS[review.reason], review.comment]
              .filter(Boolean).join(". ")}
          </p>
          {review.respondedAt && (
            <p className="break-words whitespace-pre-line">
              <span className="text-muted-foreground">Respuesta: </span>{review.response ?? "Es correcto."}
            </p>
          )}
        </div>
      )}
      {rejected && (
        <p className="break-words whitespace-pre-line text-muted-foreground">
          Corrección rechazada{rejected.comment && `: ${rejected.comment}`}
        </p>
      )}
    </>
  );
}

/** Una corrección sin resolver: cómo está el día y cómo quedaría. */
export function PendingCorrection({ day, title }: { day: ReviewDay; title: string }) {
  if (!day.correction || !awaitsCorrection(day)) return null;
  return (
    <div className="grid gap-1 rounded-lg bg-secondary px-4 py-3">
      <p className="font-medium">{title}</p>
      <p className="tabular-nums">Antes: {day.segments.map(describeSegment).join(", ") || "sin registro"}</p>
      <p className="tabular-nums">Después: {day.correction.proposed.map(describeSegment).join(", ") || "sin registro"}</p>
      <p className="break-words whitespace-pre-line">{day.correction.reason}</p>
    </div>
  );
}
