# Etapa 4 – Informes, avisos y observador: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quien supervisa, observa o administra ve cómo va el día, qué merece una mirada y un informe por fechas que puede descargar en PDF y Excel.

**Architecture:** Igual que antes: pantalla → `requireUser` → función de `src/server/`. Las cuentas viven en una función pura (`src/lib/report.ts`) que usan por igual la pantalla, el PDF y el Excel, para que nunca den números distintos. Qué pasantes puede ver cada persona se decide en un solo lugar (`src/server/scope.ts`). Los avisos no se guardan: se calculan al abrir, sobre los días sin cerrar. No hay tablas nuevas ni migraciones.

**Tech Stack:** el actual más `pdfmake` 0.3.17 y `write-excel-file` 4.1.24, ambas con licencia MIT y gratuitas. Para las pruebas, `pdfjs-dist`.

**Spec:** `docs/superpowers/specs/2026-12-31-asistencia-pasantes-design.md`, secciones 2, 3 (Horarios y alertas, Informes), 6 (Aspecto visual) y 8.

## Global Constraints

Siguen vigentes las de las etapas anteriores. Además:

- Administrador: ve a todos. Supervisor y observador: solo a sus asignados, directamente o por área. Se comprueba en cada lectura, también en las descargas.
- El observador y el administrador solo miran: ninguna pantalla les ofrece decidir, y el servidor tampoco se lo permite.
- El día en curso no entra en informes ni en avisos; solo en el panel **Hoy**.
- Las horas aceptadas y las que faltan revisar van siempre separadas.
- Tono neutro: un atraso se cuenta, no se califica. Sin rojo ni palabras como "infracción" o "incumplimiento".
- Un celular compartido es una pista, no una prueba, y el texto lo dice.
- Textos en español de Bolivia; horas en `America/La_Paz`.
- Nada se guarda en el servidor: cada archivo se genera al pedirlo y se envía con `cache-control: private, no-store`.
- No se sube la rama a GitHub hasta confirmar que `DATABASE_URL`, `DATABASE_URL_DIRECT` y `BETTER_AUTH_URL` valen solo para **Production** en Vercel: una vista previa usaría la base real.

## Cómo se cuenta (lo que debes aprobar)

| Dato | Regla |
|---|---|
| Asistido | Día con marcas que no se cerró como *no vino* ni *justificado* |
| No vino, Justificado | Solo lo que cerró un supervisor |
| Sin registro | Día esperado, sin marcas y todavía sin cerrar. **No se cuenta como falta** hasta que alguien lo revise |
| Atraso | La primera llegada pasa la hora de entrada más la tolerancia. Se informan los minutos desde la hora de entrada |
| Horas aceptadas | De los días aceptados |
| Horas por revisar | De los días sin cerrar |
| Horas totales | Aceptadas más por revisar |
| Diferencia | En los días aceptados y *no vino*: horas hechas menos horas del horario. Un día justificado no debe horas; uno sin cerrar no entra |
| Día sin salida | Cuenta como asistido, con 0 minutos en el tramo abierto |
| Feriado, domingo o fuera de la pasantía | No se espera nada: si vino, todo suma a favor y no hay atraso |

El horario es el guardado con cada día, así que cambiarlo hoy no altera informes pasados.

## Decisiones de este plan que el diseño no fijaba

| Decisión | Motivo |
|---|---|
| Los avisos salen **solo de días sin cerrar** | Al revisar el día, el aviso desaparece solo. No hace falta un botón de "descartar" |
| Ven avisos el supervisor y el administrador; el observador no | Son para quien puede actuar. El observador ve **Hoy** y los informes |
| Si el otro pasante del mismo celular no es de quien mira, se dice *otro pasante*, sin nombre | No revelar gente de otras áreas |
| Rango de hasta 366 días; por defecto, el mes en curso hasta ayer. El día 1 muestra el mes anterior | Un informe vacío al empezar el mes no sirve |
| El PDF de un grupo es un resumen; el de un pasante agrega el detalle por día y un espacio para firma y sello | Es lo que se imprime y se entrega. El espacio se quita fácilmente si no lo usan |
| El Excel trae dos hojas, **Resumen** y **Días**, con horas como números | Para sumar y filtrar sin reescribir |
| `pdfmake` y no `@react-pdf` | Medido con 2000 filas: 1 segundo contra 33 |
| `write-excel-file` y no `exceljs` o `xlsx` | `exceljs` no se actualiza desde 2024, y la versión de `xlsx` en npm es la 0.18.5, antigua |

## Review Focus

1. **Pedir por la dirección un informe de alguien no asignado**, cambiando `pasante` o `area` a mano: no se entrega nada y no se revela si existe (Tareas 2 y 4).
2. **Cambio de horario, feriado agregado tarde o pasantía terminada dentro del rango:** cada día se cuenta con lo que regía (Tareas 1 y 2).
3. **Fechas absurdas:** `desde` después de `hasta`, 30 de febrero, futuro, diez años. Mensaje claro, sin error ni consulta enorme (Tareas 2 y 3).
4. **Nombres con tildes, ñ, letras extranjeras o que empiezan con `=`:** se leen bien en PDF y Excel, y Excel no los toma como fórmula (Tarea 4).
5. **Pasante desactivado o que cambió de área:** sus días siguen en los informes, bajo su área actual (Tarea 2).

## Estructura de archivos

```
src/lib/report.ts                  cuentas de un día y de un rango (puro)
src/lib/range.ts                   leer y validar desde/hasta (puro)
src/lib/alert.ts                   avisos de un pasante (puro)
src/server/scope.ts                a quién puede ver cada persona
src/server/reports.ts              datos del informe
src/server/alerts.ts               datos de los avisos
src/server/today.ts                panel Hoy
src/server/export/{pdf,excel}.ts   archivos
src/app/informes/                  informe, detalle de un pasante y descarga
src/components/{today-panel,alert-list}.tsx
```

---

### Task 1: Cuentas del informe

**Files:** Create: `src/lib/report.ts`, `src/lib/range.ts`. Modify: `src/server/accounts.ts`. Test: `tests/unit/{report,range}.test.ts`, `tests/integration/workdays.test.ts`

**Interfaces:**
- Consumes: `Segment`, `DaySchedule`, `ReviewStatus`, `countsHours`, `isClosed`.
- Produces:
  - `type ReportDay = { date: string; status: ReviewStatus; segments: Segment[]; holiday: string | null; schedule: DaySchedule | null }`; `schedule` es nulo si ese día no se lo esperaba.
  - `type Kind = "attended" | "absent" | "justified" | "unrecorded"`
  - `dayFigures(day: ReportDay): { kind: Kind; minutes: number; expectedMinutes: number; lateMinutes: number; missingExit: boolean }`; `lateMinutes` es 0 si llegó dentro de la tolerancia.
  - `type Totals = { attended: number; absent: number; justified: number; unrecorded: number; lateDays: number; lateMinutes: number; acceptedMinutes: number; openMinutes: number; differenceMinutes: number; openDays: number }`
  - `totalsOf(days: ReportDay[]): Totals`
  - `formatDifference(minutes: number): string`
  - `readRange(from: unknown, to: unknown, today: string): { from: string; to: string; error: string | null }`

- [ ] **Step 1:** Prueba unitaria con horario de 08:00 a 12:00 y tolerancia 15:

```
lun 4  08:02-12:05  accepted   → attended, 243 min, atraso 0
mar 5  08:20-12:00  accepted   → attended, 220 min, atraso 20
mié 6  sin marcas   absent     → absent, 0 min
jue 7  sin marcas   justified  → justified, 0 min
vie 8  08:15-12:00  pending    → attended, 225 min, atraso 0

totalsOf → { attended: 3, absent: 1, justified: 1, unrecorded: 0, lateDays: 1, lateMinutes: 20,
             acceptedMinutes: 463, openMinutes: 225, differenceMinutes: -257, openDays: 1 }
```

  Y además: sin registro y `pending`, `observed` o `answered` → `unrecorded`; `absent` con marcas → `absent` y 0 minutos; sin salida → `missingExit`, 0 minutos; dos tramos de horario y llegada solo a la tarde → un atraso, desde el primer tramo; domingo trabajado y aceptado (`schedule` nulo) → suma entera a `differenceMinutes`, sin atraso; lista vacía → todo 0.
- [ ] **Step 2:** `formatDifference`: `135 → "+2 h 15 min"`, `-257 → "−4 h 17 min"`, `0 → "0 min"`.
- [ ] **Step 3:** `readRange` con hoy `2027-01-15`: sin fechas → `2027-01-01` a `2027-01-14`; con hoy `2027-02-01` → `2027-01-01` a `2027-01-31`; `hasta` de hoy o futuro → ayer. Devuelven el rango por defecto con `error`: `desde` posterior a `hasta` (`"La fecha inicial debe ser anterior a la final."`), `2027-02-30` (`"Revisa las fechas."`) y más de 366 días (`"Elige como máximo un año."`).
- [ ] **Step 4:** `npm run test:unit` → fallan. Implementar → pasan.
- [ ] **Step 5:** Pendiente de la etapa 3: al desactivar a un pasante el día que trabajó, ese día queda sin horario y el informe no lo contaría bien. Prueba de integración: marca el viernes 8, se lo desactiva el mismo día, y su fila del 8 guarda el horario; sin marcas ese día, no se crea ninguna fila. Verla fallar, implementar en `setAccountActive`, verla pasar.
- [ ] **Step 6:** Commit: `feat: cuentas del informe`.

### Task 2: Alcance y datos

**Files:** Create: `src/server/scope.ts`, `src/server/reports.ts`. Modify: `src/server/{review,workdays}.ts`. Test: `tests/integration/reports.test.ts`

**Interfaces:**
- Consumes: `totalsOf`, `isVisible`, `syncWorkdays`.
- Produces:
  - `type Viewer = Pick<SessionUser, "id" | "role">`
  - `visibleTo(viewer: Viewer): SQL`; condición sobre `interns`. Administrador: todos. Supervisor y observador: asignados, con la cuenta activa y el rol vigente **en la base**. Otros roles: ninguno.
  - `ensureAll(internIds: string[], now: Date): Promise<void>`; una sola consulta para saber a quién le faltan días, y sincroniza solo a esos.
  - `getFilters(viewer): Promise<{ areas: { id: string; name: string }[]; interns: { id: string; name: string; areaId: string; active: boolean }[] }>`; solo lo que esa persona puede ver.
  - `type ReportRow = { internId: string; name: string; areaName: string; active: boolean; reviewedThrough: string | null; totals: Totals; days: ReportDay[] }`
  - `getReport(viewer, filter: { from: string; to: string; areaId?: string; internId?: string }, now?: Date): Promise<ReportRow[]>`, por nombre.
  - `getInternDays(viewer, internId: string, range: { from: string; to: string }, now?: Date): Promise<{ row: ReportRow; days: ReviewDay[] } | null>`

- [ ] **Step 1:** Pruebas de integración:
  - administrador ve a todos; supervisor y observador, a los asignados directos y por área; asignación retirada, funcionario, pasante y observador desactivado → `[]` o `null`;
  - `areaId` o `internId` fuera de alcance devuelve lo mismo que uno inexistente;
  - con la semana de la Tarea 1 sembrada, `totals` es idéntico al de la prueba unitaria;
  - el horario cambia a mitad del rango: cada día usa el suyo; un feriado agregado después quita el *sin registro*, y un día trabajado en feriado no tiene atraso; terminar la pasantía el 5 quita 6 y 7;
  - hoy no entra, aunque `to` sea hoy; las marcas anuladas por una corrección no suman;
  - un pasante desactivado aparece si tiene días en el rango; uno activo aparece aunque no tenga ninguno;
  - 40 pasantes por 250 días responden en menos de 2 segundos, sin una consulta por pasante.
- [ ] **Step 2:** `npm run test:integration` → fallan. Implementar. `review.ts` conserva su `assignedTo`, que exige el rol de supervisor: ver no es decidir. `listReviewable` pasa a usar `ensureAll`. Correr todo → pasan, también las de las etapas 1 a 3.
- [ ] **Step 3:** Commit: `feat: datos del informe`.

### Task 3: Pantallas de informes

**Files:** Create: `src/app/informes/{page,filters}.tsx`, `src/app/informes/[id]/page.tsx`. Modify: `src/components/app-shell.tsx`, `src/components/day-facts.tsx`. Test: `tests/e2e/reports.spec.ts`

**Interfaces:**
- Consumes: `readRange`, `getFilters`, `getReport`, `getInternDays`, `DayFacts`, `LastReview`.
- Produces: `/informes?desde&hasta&area&pasante` y `/informes/[id]?desde&hasta`.

- [ ] **Step 1:** Pruebas e2e con la semana de la Tarea 1 en el mes pasado, en 375×812 y en 1280×800:
  - el menú muestra **Informes** a administrador, supervisor y observador; funcionario y pasante terminan en `/sin-permiso`;
  - el informe dice por pasante: asistidos 3, no vino 1, justificados 1, atrasos 1 (20 min), horas aceptadas `7 h 43 min`, por revisar `3 h 45 min`, total `11 h 28 min`, diferencia `−4 h 17 min` y hasta qué día está revisado;
  - atajos **Este mes** y **Mes pasado**; filtrar por área y por pasante cambia la lista y la dirección, y recargar conserva el filtro;
  - fechas inválidas muestran el mensaje de `readRange` junto al formulario y conservan el filtro;
  - tocar un pasante abre sus días, de solo lectura: el observador no ve ningún botón de decidir;
  - el supervisor tiene en el detalle un enlace **Revisar** a `/revision/[id]`; los demás no;
  - un pasante no asignado responde *no encontrada*; sin asignaciones se lee `Todavía no tienes pasantes asignados. Pide al administrador que te los asigne.`;
  - sin desplazamiento horizontal de la página.
- [ ] **Step 2:** Verlas fallar. Implementar: el formulario usa `GET`, así que funciona sin JavaScript. Tabla en PC y una tarjeta por pasante en celular. Una nota breve explica *sin registro*, *diferencia* y que hoy no entra. Correr → pasan. Revisar capturas, claro y oscuro.
- [ ] **Step 3:** Commit: `feat: informes`.

### Task 4: PDF y Excel

**Files:** Create: `src/server/export/{pdf,excel}.ts`, `src/app/informes/descargar/route.ts`. Modify: `next.config.ts`, `package.json`, `src/app/informes/{page,[id]/page}.tsx`. Test: `tests/integration/export.test.ts`, `tests/e2e/reports.spec.ts`

**Interfaces:**
- Consumes: `getReport`, `readRange`, `dayFigures`.
- Produces:
  - `reportPdf(rows: ReportRow[], info: { from: string; to: string; by: string; now: Date; detail: boolean }): Promise<Buffer>`
  - `reportExcel(rows: ReportRow[], info: { from: string; to: string }): Promise<Buffer>`
  - `GET /informes/descargar?formato=pdf|xlsx&desde&hasta&area&pasante`

- [ ] **Step 1:** Instalar las dos librerías con versión exacta. Pruebas de integración que **abren el archivo generado**: el PDF se lee con `pdfjs-dist` (dependencia solo de desarrollo) y el Excel, descomprimiendo su XML:
  - PDF: contiene título, rango, quién lo generó y cuándo, los mismos números que `totals`, `Página 1 de`, y `Ñuñez Łukasz`; con 2000 días el encabezado se repite en cada hoja y tarda menos de 5 segundos;
  - PDF de un pasante: agrega sus días y el espacio para firma y sello; el de un grupo, no;
  - Excel: hojas **Resumen** y **Días**; fechas como fechas y duraciones como números con formato `[h]:mm`; la diferencia va en horas decimales, porque Excel no muestra duraciones negativas; un nombre `=1+1` queda como texto;
  - sin filas, ambos dicen `Sin datos en estas fechas.`
- [ ] **Step 2:** Verlas fallar, implementar, verlas pasar. En `pdfmake`, letra Roboto (viene incluida) y políticas que niegan abrir direcciones y archivos ajenos a esa letra.
- [ ] **Step 3:** Prueba e2e: **Descargar PDF** y **Descargar Excel** bajan `asistencia-2026-12-01-a-2026-12-31.pdf` y `.xlsx` con el filtro de la pantalla; sin sesión o con otro rol → 401; formato o fechas inválidas → 400; un pasante ajeno → 404; cabecera `private, no-store`.
- [ ] **Step 4:** Implementar la ruta. Las fuentes del PDF se leen del disco: agregar `pdfmake` a `serverExternalPackages` y sus fuentes a `outputFileTracingIncludes`. **Comprobar dentro de la imagen de Docker** que el PDF se genera, porque en desarrollo funcionaría aunque falten.
- [ ] **Step 5:** Commit: `feat: informes en pdf y excel`.

### Task 5: Avisos

**Files:** Create: `src/lib/alert.ts`, `src/server/alerts.ts`. Test: `tests/unit/alert.test.ts`, `tests/integration/alerts.test.ts`

**Interfaces:**
- Consumes: `dayFigures`, `visibleTo`, `ensureAll`.
- Produces:
  - `ALERT_KINDS = ["shared-device", "overdue", "no-record", "missing-exit", "far", "late"]`, en ese orden de importancia.
  - `type Alert = { kind: AlertKind; dates: string[]; with?: string[] }`
  - `alertsOf(days: (ReportDay & { far: boolean; sharedWith: string[] })[], today: string): Alert[]`; uno por tipo, con sus fechas.
  - `describeAlert(alert: Alert): string`
  - `listAlerts(viewer, now?): Promise<{ internId: string; name: string; alerts: Alert[] }[]>`

- [ ] **Step 1:** Pruebas unitarias de los textos:

```
late           1 día    → "Llegó después de su horario el martes 5 de enero."
late           3 días   → "Llegó después de su horario 3 días."
no-record      1 día    → "Sin registro el miércoles 6 de enero."
missing-exit   1 día    → "Sin salida marcada el jueves 7 de enero."
far            1 día    → "Marcó lejos de la oficina el viernes 8 de enero."
shared-device  1 día    → "Marcó con el mismo celular o computadora que Luis el lunes 4 de enero. Puede ser prestado."
overdue                 → "Tiene días por revisar desde el lunes 4 de enero."
```

  `overdue`: un día sin cerrar de hace 8 días avisa; de hace 7, no. Un día cerrado no produce ningún aviso.
- [ ] **Step 2:** Pruebas de integración: dos pasantes con el mismo dispositivo **el mismo día** se avisan mutuamente; en días distintos, no; el que no está en el alcance aparece como `otro pasante`; una marca de una corrección, sin dispositivo, no cuenta; aceptar el día borra sus avisos; reabrirlo los devuelve; sin oficina configurada no hay avisos de lejanía; observador, funcionario y pasante reciben `[]`.
- [ ] **Step 3:** Verlas fallar, implementar, verlas pasar. Commit: `feat: avisos`.

### Task 6: Panel de inicio

**Files:** Create: `src/server/today.ts`, `src/components/{today-panel,alert-list}.tsx`. Modify: `src/app/inicio/page.tsx`. Test: `tests/integration/today.test.ts`, `tests/e2e/home.spec.ts`

**Interfaces:**
- Consumes: `visibleTo`, `listAlerts`, `listReviewable`.
- Produces: `getTodayPanel(viewer, now?): Promise<{ internId: string; name: string; areaName: string; state: "in" | "out" | "waiting" | "off"; at: string | null }[]>`; solo cuentas activas.

- [ ] **Step 1:** Pruebas de integración: con una llegada → `in` y su hora; con salida → `out`; sin marcas y con horario hoy → `waiting`; sin horario hoy, feriado o fuera de la pasantía → `off`; en día libre pero con marca → `in`.
- [ ] **Step 2:** Pruebas e2e en 375×812:
  - el supervisor ve **Hoy** (`Ana, llegó 08:02`, `Luis, todavía no marcó`), **Para mirar** con sus avisos, y cuántos días tiene por revisar; cada aviso lleva a `/revision/[id]`;
  - el administrador ve lo mismo de todos, con enlace al detalle del informe, y debajo sus secciones de siempre;
  - el observador ve **Hoy** e **Informes**, sin avisos;
  - sin avisos: `Nada pendiente de mirar.`; más de 5 personas con avisos: las primeras 5 y **Ver todos**;
  - aceptar los días y volver al inicio quita los avisos;
  - el inicio del funcionario y del pasante no cambia.
- [ ] **Step 3:** Verlas fallar, implementar, verlas pasar. Revisar capturas en celular y PC, claro y oscuro. Commit: `feat: panel de inicio`.

### Task 7: Cierre

**Files:** Modify: `README.md`, `docs/{guia-diaria,despliegue}.md`, `tests/e2e/journey.spec.ts`

- [ ] **Step 1:** README: etapa 4 de 5, cómo se cuenta y capturas con datos inventados. Guía diaria: cómo sacar un informe y en qué quedamos, incluida la página ya publicada. Despliegue: que las variables reales valgan solo para Production.
- [ ] **Step 2:** El recorrido completo termina con el informe: tras aceptar, el observador ve las mismas horas y descarga el PDF.
- [ ] **Step 3:** A la vez `lint`, `typecheck`, `test:unit` y `test:integration`; luego `build` y las pruebas de navegador repartidas en cinco grupos; luego la imagen de Docker con una base temporal. `npm audit` sin avisos nuevos. Todo sin errores.
- [ ] **Step 4:** Commit: `docs: etapa 4`.

## Comprobación con el usuario

- Abrir el PDF en un celular e imprimirlo; abrir el Excel en el programa que use la institución.
- Comparar el informe de una semana con una cuenta hecha a mano.
- ¿Los avisos ayudan o molestan?

## No incluye

- Informe descargable para el propio pasante, avisos por correo o WhatsApp, y formato propio de la institución.
- Pendientes menores de la etapa 3: retirar o editar una corrección enviada, mensaje al perder una asignación, y foco del teclado.
