# Etapa 6: calendario, días pasados y paneles

> **Para quien lo ejecute:** usar superpowers:executing-plans, tarea por tarea. Los pasos llevan casillas para seguir el avance.

**Objetivo:** que cada rol vea de un vistazo cómo va la asistencia, y que un pasante pueda completar días pasados para que su supervisor los acepte.

**Enfoque:** se amplían las correcciones existentes; no se crea otro tipo de asistencia. Una sola función decide el estado de cada día y todas las pantallas la usan. Los gráficos son HTML y SVG propios, hechos en el servidor.

**Tecnología:** la misma. Sin dependencias nuevas.

**Diseño:** `docs/superpowers/specs/2027-01-01-calendario-y-paneles-design.md`.

## Restricciones

- Costo cero. Textos en español simple y tono neutro. Nombres del código en inglés.
- Leer la guía de Next.js en `node_modules/next/dist/docs/` antes de tocar páginas, formularios o acciones.
- Cambios de base solo para agregar. Las marcas no se borran ni se editan.
- Cada consulta comprueba en el servidor qué puede ver esa persona.
- Estado nunca solo por color: siempre hay leyenda, detalle y texto para lectores de pantalla.
- Pantallas útiles desde 320 px, en claro y oscuro. Zonas táctiles del calendario de al menos 40 px de alto.
- Horas por jornadas con `hoursOf`; 4 horas por medio día.
- Commits en `etapa-6-calendario`. No se une ni se publica sin que el usuario lo pida.

## Casos que suelen fallar

| Caso | Qué debe pasar | Tarea |
|---|---|---|
| El pasante empezó antes de tener cuenta | Ve esos días Sin llenar; el supervisor no recibe avisos por ellos | 1 |
| Retira un día anterior a la cuenta que había enviado | Vuelve a Sin llenar y desaparece de la revisión | 2 |
| El supervisor acepta mientras el pasante retira o reenvía | Gana uno; el otro ve que el día cambió | 2 |
| Un observador o funcionario abre el calendario de alguien que no le toca | No lo ve, igual que si no existiera | 5 |
| Un mes sin días, o un equipo sin pasantes | Texto que lo explica, sin gráficos vacíos ni divisiones por cero | 4 y 5 |

## Tarea 1: el estado de cada día

**Archivos:** crear `src/lib/calendar.ts`, `src/server/calendar.ts`, `tests/unit/calendar.test.ts`, `tests/integration/calendar.test.ts`; cambiar `src/server/review.ts` (`getOwnDay`), `src/server/attendance.ts` (`since`), `src/server/workdays.ts` (exportar `weekOf`).

**Entrega:**

```ts
export const CALENDAR_STATES = ["accepted", "review", "fix", "empty", "holiday", "closed"] as const;
export type CalendarState = (typeof CALENDAR_STATES)[number];
export const CALENDAR_LABELS: Record<CalendarState, string>;
// Aceptado, En revisión, Por corregir, Sin llenar, Feriado, Sin asistencia
export function calendarState(day: {
  date: string; today: string; status: ReviewStatus; hasMarks: boolean; missingExit: boolean;
  expected: boolean; holiday: boolean; pendingCorrection: boolean;
}): CalendarState | null;
export type CalendarDay = {
  date: string; state: CalendarState | null; holiday: string | null; segments: Segment[];
  description: string | null; halfDays: Halves | null; suggested: Halves | null;
  filledLater: boolean; comment: string | null; status: ReviewStatus;
};
// src/server/calendar.ts
export async function getCalendar(internId: string, month: string, now?: Date):
  Promise<{ since: string; days: CalendarDay[] } | null>;
// la fecha menor entre el inicio de la pasantía y la creación de la cuenta
export const sinceOf: (startDate: string, createdAt: Date) => string;
```

`days` trae todos los días del mes, en orden. `comment` es el último pedido del supervisor sin resolver. `filledLater` es cierto si hay marcas o una corrección pendiente y ninguna marca original.

- [ ] Prueba unitaria `calendarState`, un caso por fila de este orden; gana la primera que se cumple:
  1. futuro: `holiday` si es feriado, si no `null`
  2. `accepted` → `accepted`; `absent` o `justified` → `closed`
  3. corrección pendiente → `review`
  4. `observed` → `fix`
  5. hoy → `null`
  6. `answered` → `review`
  7. sin marcas: feriado → `holiday`; esperado → `empty`; si no, `null`
  8. con marcas: sin salida → `fix`; si no, `review`
- [ ] Pruebas de integración: cuenta creada el 10 con inicio el 1 da `empty` en los días 1 al 9 que le tocan; `listAlerts`, `listReviewable` y `getReport` no cambian por ellos; un día fuera de las fechas de la pasantía da `null`; `getOwnDay` acepta el día 1 y rechaza el anterior.
- [ ] Ver fallar, programar, ver pasar: `npm run test:unit` y `npm run test:integration -- calendar attendance`.
- [ ] Commit: `feat: estado de cada día para el calendario`.

## Tarea 2: llenar días pasados y decidir en un paso

**Archivos:** `src/db/schema.ts` y migración 0012 (`corrections.description`, texto nulo), `src/server/corrections.ts`, `src/server/review.ts`, `src/lib/day.ts`, `src/app/revision/actions.ts`, `src/components/review-panel.tsx`, `src/components/day-facts.tsx`, `src/app/asistencia/[fecha]/`, `src/server/export/`, pruebas de correcciones y revisión.

**Entrega:**

```ts
requestCorrection(internId, date, { proposed, reason, description?: string, version }, now?)
ReviewDay & { filledLater: boolean }
ReviewDay["correction"] & { description: string | null }
applyCorrection(tx, correctionId, day, proposed)   // el `apply` actual, exportado
```

`decide` absorbe a `decideCorrection`, que se elimina junto con su acción y sus botones.

Reglas de `decide` con una corrección pendiente:
- **accept:** aplica las marcas, copia la descripción si vino, marca la corrección aceptada y cierra el día, todo en una transacción. La jornada es la elegida o la sugerida por las horas propuestas.
- **accept con propuesta vacía:** cierra el día como `absent`.
- **observe:** exige comentario, marca la corrección rechazada y deja el día en `observed`.
- **absent y justify:** no se ofrecen; primero se acepta o se pide corregir.

Otras reglas:
- `observe` también se permite en un día `answered`.
- Un día anterior a la cuenta se crea sin horario; al aceptarlo se guarda el de ese día de la semana.
- En un día sin marcas, `description` es obligatoria («Escribe qué hiciste.») y el motivo vacío se guarda como «Llenado después». En un día con marcas, el motivo sigue siendo obligatorio.

- [ ] Pruebas de integración, antes del código:
  - llenar un día vacío no suma; aceptarlo suma, deja la descripción y deja una sola decisión
  - propuesta 08:00 a 16:00 sugiere 2 medios días; el supervisor puede elegir 1
  - pedir corrección sin comentario falla y no cambia nada
  - pedir, reenviar, pedir otra vez, reenviar y aceptar
  - aceptar varios días llenados; si uno cambió, no se acepta ninguno
  - aceptar y retirar a la vez: gana uno solo
  - día anterior a la cuenta: enviar, retirar y comprobar que sale de la revisión
  - otro supervisor no puede decidir; «Aceptar todo» no toca días llenados después
- [ ] Generar la migración con `npm run db:generate` y comprobar que solo agrega una columna.
- [ ] Programar. Cambiar las pruebas que usaban `decideCorrection` a `decide`.
- [ ] Pantallas: «Llenar este día» o «Corregir y enviar» según el estado; «Siguiente día sin llenar» después de enviar; «Llenado después» visible para el supervisor; «Por corregir» y «Pedir corrección» en lugar de «Observado» y «Observar», también en PDF y Excel.
- [ ] Prueba de navegador: el pasante llena, el supervisor pide corregir, el pasante reenvía y el supervisor acepta.
- [ ] Commit: `feat: llenar días pasados y revisarlos en un paso`.

## Tarea 3: notas personales

**Archivos:** `src/db/schema.ts` y migración 0013 (`notes`), crear `src/server/notes.ts`, `src/app/notes-actions.ts`, `src/components/note-form.tsx`, `tests/integration/notes.test.ts`; cambiar `src/app/que-se-guarda/page.tsx`.

**Entrega:** tabla `notes` (`id`, `user_id`, `date`, `text`, `updated_at`, única por usuario y fecha) y:

```ts
getNotes(userId: string, month: string): Promise<Map<string, string>>
saveNote(userId: string, date: string, text: string, now?: Date): Promise<void>  // vacío la borra
```

- [ ] Pruebas: guardar, cambiar y borrar; dos personas con la misma fecha no se mezclan; 501 caracteres y una fecha inválida fallan; el texto no aparece en `audit_logs`; ninguna función de informes, revisión o exportación lo devuelve.
- [ ] Programar. Junto al campo: «En el sistema solo tú ves esta nota».
- [ ] Aviso: «Tus notas personales: en el sistema solo las ves tú. Quien maneja la base de datos o sus copias podría leerlas.»
- [ ] Commit: `feat: notas personales por día`.

## Tarea 4: inicio e historial del pasante

**Archivos:** crear `src/lib/progress.ts`, `src/components/month-calendar.tsx`, `src/components/charts.tsx`, `src/app/inicio/intern-board.tsx`, `tests/unit/progress.test.ts`, `tests/e2e/calendar.spec.ts`; cambiar `src/app/inicio/page.tsx`, `src/app/asistencia/page.tsx`, `src/app/globals.css`.

**Entrega:**

```ts
// src/lib/progress.ts
export type Progress = {
  acceptedHours: number; reviewHours: number;
  counts: Record<"accepted" | "review" | "fix" | "empty" | "closed", number>;
  weeks: { from: string; to: string; acceptedHours: number; reviewHours: number;
           state: "fix" | "empty" | "review" | "done" | "none"; days: CalendarDay[] }[];
};
export function progressOf(days: CalendarDay[]): Progress;
// componentes
<MonthCalendar month days notes today selected path />
<WeekBars weeks /> <DayRing counts hours /> <PeopleBars rows /> <AttendanceBars days total />
```

Semanas de lunes a domingo, recortadas al mes. El estado de la semana es el primero que aparezca en este orden: por corregir, sin llenar, en revisión, completa.

Colores, comprobados para daltonismo:

| | Aceptado | En revisión | Por corregir |
|---|---|---|---|
| Claro | `#1f7a4d` | `#3563cf` | `#d98a1f` |
| Oscuro | `#2f9e68` | `#5b86ee` | `#c98a20` |

Sin llenar es un borde discontinuo; Feriado, gris claro; Sin asistencia, gris con borde continuo. El número de cada día debe contrastar al menos 4,5 a 1 con su fondo.

- [ ] Pruebas de `progressOf`: diciembre de 2026 de la maqueta da 32 h aceptadas, 8 h en revisión y cuentas 7, 2, 1 y 2; un mes vacío da ceros; una semana partida por el fin de mes solo suma sus días.
- [ ] Inicio: botón para marcar, resumen, calendario, detalle con nota y acción, y dos gráficos. El día elegido va en la dirección (`?mes=&dia=`) para que funcione volver atrás.
- [ ] Mi asistencia: historial por semana con días, horas, estado, lo que hizo y notas. En el celular, una tarjeta por semana.
- [ ] Prueba de navegador: tocar un día sin llenar lleva a completarlo; los días no muestran letras; teclado y nombre accesible; 320 px sin desplazamiento horizontal; contraste de cada estado calculado en la prueba, en claro y oscuro.
- [ ] Mirar capturas de celular y computadora, en claro y oscuro, y corregir lo que se vea mal.
- [ ] Commit: `feat: calendario y avance del pasante`.

## Tarea 5: panel del equipo

**Archivos:** crear `src/server/team.ts`, `src/components/team-board.tsx`, `src/app/equipo/[id]/page.tsx`, `tests/integration/team.test.ts`, `tests/e2e/team.spec.ts`; cambiar `src/app/inicio/page.tsx`, `src/server/calendar.ts`.

**Entrega:**

```ts
getTeam(viewerId: string, now?: Date): Promise<{
  people: { internId: string; name: string; areaName: string; today: TodayPerson["state"]; at: string | null;
            week: { date: string; state: CalendarState | null }[]; acceptedHours: number; toReview: number }[];
  attendance: { date: string; present: number; expected: number }[];
  areas: { name: string; acceptedHours: number }[];
}>
getTeamCalendar(viewerId: string, internId: string, month: string, now?: Date):
  Promise<{ name: string; areaName: string; days: CalendarDay[] } | null>
```

Las horas son del mes actual y la semana va de lunes a viernes, más sábado o domingo si alguien tiene horario o marcas. Ambas usan `visibleTo`. Para el equipo, los días anteriores a la cuenta que nadie envió no llevan estado. Una cantidad fija de consultas, sin una por pasante.

- [ ] Pruebas: el supervisor ve a los suyos; el observador, lo mismo; el administrador, a todos; funcionario, pasante y cuenta inactiva reciben vacío o `null`; nunca se devuelve una nota; sin pasantes no falla.
- [ ] Inicio del supervisor, observador y administrador: gráficos, tabla y después los avisos que ya existen. Horas por área solo para el administrador. En el celular, una tarjeta por pasante.
- [ ] «Ver calendario» abre `/equipo/[id]`. Solo el supervisor ve «Revisar» ahí.
- [ ] Pruebas de navegador por rol y capturas.
- [ ] Commit: `feat: panel del equipo con gráficos`.

## Tarea 6: calendario y verificaciones de los demás roles

**Archivos:** crear `src/app/calendario/page.tsx`, `tests/e2e/calendar-roles.spec.ts`; cambiar `src/server/verifications.ts`, `src/app/inicio/page.tsx`, `src/components/app-shell.tsx`, `src/app/que-se-guarda/page.tsx`, `tests/integration/verifications.test.ts`.

**Entrega:** `listVerified(verifierId: string, now?: Date): Promise<{ at: Date; name: string; areaName: string; kind: MarkKind }[]>`, de los últimos 30 días, lo más reciente primero.

- [ ] Pruebas: cada quien ve solo las verificaciones que hizo; las de hace 31 días no salen.
- [ ] `/calendario`, para todos menos el pasante: feriados y notas propias. El administrador puede ir de un día a Feriados. Entra en el menú de esos roles.
- [ ] Inicio del funcionario: cómo escanear y sus verificaciones.
- [ ] Aviso: el funcionario también ve la lista de quienes verificó en los últimos 30 días.
- [ ] Commit: `feat: calendario y verificaciones por rol`.

## Tarea 7: cierre

- [ ] Actualizar `README.md`, las hojas de `docs/piloto/` y el diseño general donde digan «Observado» o describan las correcciones.
- [ ] Probar la migración sobre una copia de la base local con datos de la etapa 5: no cambia ningún total ya aceptado.
- [ ] Repetir todo: `npm run lint`, tipos, `npm run build`, unitarias, integración, navegador y Docker.
- [ ] Revisión independiente de la rama completa contra el diseño. Corregir lo importante con una prueba que falle primero.
- [ ] Mostrar el resultado al usuario en `localhost` antes de unir o publicar.
- [ ] Commit: `docs: calendario y paneles`.
