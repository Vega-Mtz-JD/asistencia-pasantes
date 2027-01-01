import { sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { interns } from "@/db/schema";
import type { Role } from "@/lib/roles";

/**
 * Qué pasantes puede mirar una persona, según su rol y su cuenta en la base: el administrador,
 * a todos; supervisor y observador, a sus asignados. La consulta debe incluir `interns`.
 * Mirar no es decidir: eso lo comprueba review.ts.
 */
export const visibleTo = (viewerId: string, roles: Role[] = ["admin", "supervisor", "viewer"]): SQL => sql`exists (
  select 1 from "user" as viewer
  where viewer.id = ${viewerId} and viewer.active
    and viewer.role::text in (${sql.join(roles.map((role) => sql`${role}`), sql`, `)})
    and (
      viewer.role = 'admin'
      or (viewer.role in ('supervisor', 'viewer') and exists (
        select 1 from assignments
        where assignments.assignee_id = viewer.id
          and (assignments.intern_id = interns.user_id or assignments.area_id = interns.area_id)
      ))
    )
)`;

/** Qué decir a quien no tiene ningún pasante activo para mirar. */
export async function explainEmpty(viewerId: string): Promise<string> {
  return (await db.$count(interns, visibleTo(viewerId)))
    ? "Tus pasantes asignados ya no tienen la cuenta activa. Sus días siguen en Informes."
    : "Todavía no tienes pasantes asignados. Pide al administrador que te los asigne.";
}
