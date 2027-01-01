import { COLUMNS, SHEET_COLUMNS, type Totals } from "@/lib/report";

/** Los totales de una persona, en parejas de nombre y valor. */
export function Figures({ totals, className = "" }: { totals: Totals; className?: string }) {
  return (
    <dl className={`grid grid-cols-2 gap-x-6 sm:grid-cols-3 ${className}`}>
      {[...SHEET_COLUMNS, ...COLUMNS].map(({ label, value }) => (
        <div key={label} className="grid border-t py-2">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="font-medium tabular-nums">{value(totals)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function HowItCounts() {
  return (
    <details className="max-w-prose text-muted-foreground">
      <summary className="w-fit cursor-pointer rounded font-medium text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        Cómo se cuenta
      </summary>
      <ul className="mt-3 grid list-disc gap-2 pl-5">
        <li>El informe llega hasta ayer, porque el día de hoy todavía no terminó.</li>
        <li><strong>Medios días</strong> y <strong>días completos</strong> son lo que va a la planilla: 4 y 8 horas, según lo que aceptó el supervisor. Un día y medio cuenta como uno de cada uno. Las demás horas son exactas.</li>
        <li><strong>Sin registro</strong> es un día esperado que nadie revisó. No se cuenta como falta hasta que el supervisor lo cierre.</li>
        <li><strong>Atrasos</strong> cuenta los días en que llegó después de la tolerancia, y los minutos desde su hora de entrada.</li>
        <li><strong>Horas aceptadas</strong> son las de días que aceptó un supervisor; <strong>horas por revisar</strong>, las demás. Un día sin salida marcada suma solo sus tramos completos.</li>
        <li><strong>Diferencia</strong> compara las horas hechas con las de su horario, solo en días ya revisados. Un día justificado no debe horas.</li>
      </ul>
    </details>
  );
}
