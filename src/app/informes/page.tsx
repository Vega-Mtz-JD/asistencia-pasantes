import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { FormError, SelectField } from "@/components/form";
import { Button } from "@/components/ui/button";
import { COLUMNS, SHEET_COLUMNS } from "@/lib/report";
import { formatDay } from "@/lib/time";
import { requireUser } from "@/server/guard";
import { getFilters, getReport, type ReportRow } from "@/server/reports";
import { Figures, HowItCounts } from "./figures";
import { readQuery, toQuery } from "./query";
import { Downloads, linkStyle, MonthLinks, RangeFields } from "./range-fields";

export const metadata: Metadata = { title: "Informes" };

export default async function ReportsPage({ searchParams }: PageProps<"/informes">) {
  const user = await requireUser("admin", "supervisor", "viewer");
  const { range, error, areaId, internId } = readQuery(await searchParams);
  const filters = await getFilters(user.id);
  if (!filters.interns.length)
    return (
      <AppShell user={user} title="Informes">
        <p className="max-w-prose text-lg">
          {user.role === "admin"
            ? "Todavía no hay pasantes con sus datos completos. Complétalos en Cuentas."
            : "Todavía no tienes pasantes asignados. Pide al administrador que te los asigne."}
        </p>
      </AppShell>
    );
  const rows = error ? [] : await getReport(user.id, { ...range, areaId, internId });

  return (
    <AppShell user={user} title="Informes">
      <div className="grid gap-8">
        {/* La clave vuelve a llenar los campos cuando cambia la dirección. */}
        <Form key={toQuery({ ...range, areaId, internId })} action="/informes"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <RangeFields {...range} />
          <SelectField label="Área" name="area" defaultValue={areaId}>
            <option value="">Todas</option>
            {filters.areas.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </SelectField>
          <SelectField label="Pasante" name="pasante" defaultValue={internId}>
            <option value="">Todos</option>
            {filters.interns.map(({ id, name, active }) => (
              <option key={id} value={id}>{active ? name : `${name} (inactivo)`}</option>
            ))}
          </SelectField>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 sm:col-span-full">
            <Button type="submit" className="h-11 px-5 text-base">Ver informe</Button>
            <MonthLinks href={(month) => `/informes?${toQuery({ ...month, areaId, internId })}`} />
          </div>
        </Form>
        <FormError>{error}</FormError>
        {!error && (rows.length ? (
          <>
            <Downloads query={toQuery({ ...range, areaId, internId })} />
            <Rows rows={rows} query={toQuery(range)} />
          </>
        ) : <p className="text-lg">Sin datos en estas fechas.</p>)}
        <HowItCounts />
      </div>
    </AppShell>
  );
}

const about = (row: ReportRow) =>
  [row.areaName, !row.active && "cuenta inactiva"].filter(Boolean).join(", ");
const reviewed = (row: ReportRow) =>
  row.reviewedThrough ? `Revisado hasta el ${formatDay(row.reviewedThrough)}` : "Sin días revisados";

/** Las demás horas exactas quedan en el detalle de cada persona, para que los nombres quepan. */
const ONLY_IN_DETAIL = ["Horas por revisar", "Horas totales", "Diferencia"];
const TABLE = [...SHEET_COLUMNS, ...COLUMNS.filter(({ label }) => !ONLY_IN_DETAIL.includes(label))];

/** Tabla en la computadora y una tarjeta por persona en el celular. */
function Rows({ rows, query }: { rows: ReportRow[]; query: string }) {
  const name = (row: ReportRow) => (
    <Link href={`/informes/${row.internId}?${query}`} className={linkStyle}>{row.name}</Link>
  );
  return (
    <>
      <table className="hidden w-full text-left text-sm lg:table">
        <thead>
          <tr className="border-b align-bottom">
            <th scope="col" className="py-2 pr-3 font-medium">Pasante</th>
            {TABLE.map(({ label }) => (
              <th key={label} scope="col" className="px-1.5 py-2 text-right font-medium">{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.internId} className="border-b align-top">
              <th scope="row" className="py-3 pr-3 font-normal">
                <span className="text-base">{name(row)}</span>
                <span className="block text-muted-foreground">{about(row)}</span>
                <span className="block text-muted-foreground">{reviewed(row)}</span>
              </th>
              {TABLE.map(({ label, value }) => (
                <td key={label} className="px-1.5 py-3 text-right whitespace-nowrap tabular-nums">{value(row.totals)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="grid gap-10 lg:hidden">
        {rows.map((row) => (
          <li key={row.internId} className="grid gap-3">
            <div>
              <h2 className="text-xl">{name(row)}</h2>
              <p className="text-muted-foreground">{about(row)}</p>
              <p className="text-muted-foreground">{reviewed(row)}</p>
            </div>
            <Figures totals={row.totals} />
          </li>
        ))}
      </ul>
    </>
  );
}
