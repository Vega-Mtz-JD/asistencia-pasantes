# Etapa 3 – Verificar y revisar: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un funcionario confirma a un pasante escaneando su QR, y el supervisor cierra días o semanas acumuladas de una vez, con observaciones, respuestas y correcciones.

**Architecture:** Igual que antes: pantalla → acción con `requireUser` → función de `src/server/` con las reglas. Cada día esperado se guarda como fila de `workdays` con el horario que regía, para que cambiar un horario no altere el pasado. Toda decisión lleva la versión del día que la persona vio: si cambió mientras tanto, no se aplica. El QR y el escaneo son textos firmados con HMAC; no ocupan tablas.

**Tech Stack:** el actual más `qr` 0.7 (sin dependencias, licencia MIT o Apache-2.0).

**Spec:** `docs/superpowers/specs/2026-12-31-asistencia-pasantes-design.md`, secciones 2, 3 (QR, Revisión acumulada, Estados, Correcciones), 7 y 8.

## Global Constraints

Siguen vigentes las de las etapas 1 y 2. Además:

- El supervisor solo ve y decide sobre pasantes asignados, directamente o por su área. Se comprueba en cada lectura y en cada acción.
- El día en curso nunca se revisa ni se corrige.
- Ninguna marca se borra ni cambia de hora. Una corrección anula la original y agrega otra, y el día dice que fue corregido.
- `no vino` y `justificado` no suman horas.
- Tono neutro: `Observar` es preguntar, no sancionar.
- Los bloqueos sobre `user` e `interns` usan `no key update`. Con `update` chocan con las claves foráneas de otra transacción y se traban. Orden: administradores, `user`, `interns`, `workdays`.
- Cada decisión sobre un día y cada corrección se registran con `logAudit` en la misma transacción.
- Las migraciones conservan los datos y se aplican enseguida a la base de desarrollo.

## Decisiones de este plan que el diseño no fijaba

| Decisión | Motivo |
|---|---|
| Un supervisor **no asignado** que escanea ve la verificación rápida, como un funcionario | También puede confirmar a quién vio |
| El administrador no verifica | El diseño no le da ese permiso |
| **Aceptar todo** cierra solo días *pendientes* con entrada y salida y sin corrección por resolver | Un día observado o con una duda merece una mirada propia |
| Una corrección propone **cómo debió quedar el día completo**: cambiar, agregar o quitar marcas | Corregir una por una permite estados imposibles, como dos llegadas seguidas |
| Solo se corrigen días ya terminados, desde el siguiente | Hoy todavía pueden llegar marcas que la corrección pisaría |
| Pedir una corrección cuenta como respuesta a la observación | Evita explicar lo mismo dos veces |
| Un día cerrado no admite correcciones; el supervisor puede reabrirlo | Lo cerrado no cambia sin que él lo sepa |
| Al desactivar una cuenta dejan de generarse días | Un pasante que se fue no acumula "sin registro" |

## Review Focus

1. **El pasante responde o pide una corrección mientras el supervisor tiene la lista abierta:** *Aceptar todo* no cierra lo que el supervisor no vio (Tareas 4, 5 y 6).
2. **Se cambia el horario, un feriado o las fechas después de ocurridos los días:** el pasado no gana ni pierde faltas por el horario nuevo; un feriado agregado tarde sí libera el día (Tarea 1).
3. **El funcionario escanea sin sesión y tarda en escribir su clave:** el escaneo sigue vivo 10 minutos, aunque el QR venza a los 60 segundos (Tareas 2 y 3).
4. **Captura del QR reenviada, QR alterado o de una cuenta desactivada:** no sirve, y el mensaje dice qué hacer (Tareas 2 y 3).
5. **Un supervisor pierde la asignación con la página abierta:** su siguiente acción se rechaza (Tareas 4 y 5).

## Estructura de archivos

```
src/lib/day.ts                     estados, decisiones permitidas y nombres (puro)
src/lib/correction.ts              validar y comparar un día propuesto (puro)
src/server/workdays.ts             días esperados y su horario
src/server/signed.ts               textos firmados con vencimiento
src/server/qr.ts                   QR y escaneo
src/server/verifications.ts        verificación rápida
src/server/review.ts               permisos, lista pendiente y decisiones
src/server/corrections.ts          pedir y resolver correcciones
src/app/mi-qr/                     QR del pasante
src/app/api/qr/route.ts            QR nuevo cada 30 s
src/app/qr/[token]/route.ts        entrada del escaneo
src/app/verificar/                 verificación, y revisión si está asignado
src/app/revision/                  lista de pasantes y revisión de uno
src/app/asistencia/[fecha]/        un día del pasante: responder y corregir
```

---

### Task 1: Días esperados que no cambian solos

**Files:** Create: `src/server/workdays.ts`, `src/lib/day.ts`, migración `0005`. Modify: `src/db/schema.ts`, `src/lib/workday.ts`, `src/server/{attendance,organization,accounts}.ts`, `src/app/asistencia/page.tsx`, `src/app/inicio/{actions.ts,description-form.tsx,home-state.ts}`. Test: `tests/integration/workdays.test.ts`, y los existentes de historial

**Interfaces:**
- Produces:
  - `REVIEW_STATUSES = ["pending", "observed", "answered", "accepted", "absent", "justified"]`; `REVIEW_LABELS`: `Por revisar`, `Observado`, `Respondido`, `Aceptado`, `No vino`, `Justificado`; `isClosed(status): boolean`. El tipo es `ReviewStatus`; `DayStatus` ya existe en `workday.ts` y describe las marcas, no la revisión.
  - `workdays`: agrega `status` (`pending`), `version` (1) y `schedule` jsonb nulo: `{ toleranceMinutes: number; blocks: { startTime: string; endTime: string }[] }`.
  - `interns`: agrega `synced_through date` nulo.
  - `syncWorkdays(tx: Tx, internId: string, now: Date): Promise<void>`
  - `monthDays` recibe `expected: Set<string>` en lugar de `schedule`; el resto igual.
  - `setDescription(internId, text, date, now?)`.

- [ ] **Step 1:** Pruebas de integración, con cuenta creada el lunes `2027-01-04` y horario de lunes a viernes:
  - el viernes 8, `syncWorkdays` deja filas del 4 al 7, con su horario y tolerancia; repetirlo, también a la vez, no duplica nada;
  - un día con marcas conserva sus marcas y recibe el horario;
  - el 8 se cambia el horario a solo lunes: el historial sigue mostrando `Sin registro` del 5 al 7, y a partir del 8 solo cuentan los lunes;
  - un feriado agregado después para el 6 lo quita de `Sin registro`; quitarlo lo devuelve;
  - adelantar la fecha final al 5 oculta 6 y 7; volver a extenderla los devuelve;
  - una cuenta desactivada el 6 y reactivada el 13 no tiene días del 6 al 12;
  - `getMonth` no suma las horas de un día `absent` o `justified`.
- [ ] **Step 2:** `npm run test:integration` → fallan. Implementar:
  - `syncWorkdays` bloquea al pasante e inserta los días de su horario desde `synced_through + 1` (o la creación de la cuenta) hasta ayer, **sin mirar feriados ni fechas de pasantía**, y avanza `synced_through`. En las filas que ya existen solo completa `schedule` si es nulo.
  - Se llama al leer historial o revisión, en `saveIntern` **antes** de cambiar el horario y en `setAccountActive` antes de desactivar. Al reactivar, `synced_through` pasa a ayer.
  - Un día se muestra si tiene marcas, si ya no está `pending`, o si no es feriado y cae dentro de la pasantía.
- [ ] **Step 3:** Correr todo, incluidas las pruebas de la etapa 2 → pasan.
- [ ] **Step 4:** Pendiente de la etapa 2: guardar "¿Qué hiciste hoy?" después de medianoche lanza `"Ya es otro día. Recarga la página."`. Prueba, verla fallar, implementar.
- [ ] **Step 5:** Commit: `feat: días esperados con su horario`.

### Task 2: QR del pasante y escaneo

**Files:** Create: `src/server/{signed,qr}.ts`, `src/app/api/qr/route.ts`, `src/app/mi-qr/{page,qr-view}.tsx`, `src/app/qr/[token]/route.ts`. Modify: `src/proxy.ts`, `src/app/ingresar/{page,login-form}.tsx`, `src/app/cambiar-clave/actions.ts`, `src/components/app-shell.tsx`, `src/app/inicio/mark-panel.tsx`. Test: `tests/unit/{signed,qr}.test.ts`, `tests/e2e/qr.spec.ts`

**Interfaces:**
- Produces:
  - `sign(purpose: string, value: string, now: Date): string`; `readSigned(purpose: string, token: string, maxAgeSeconds: number, now: Date): string | null`. HMAC-SHA256 con `BETTER_AUTH_SECRET`; comparación con `timingSafeEqual`.
  - `createQr(internId: string, now?: Date): { url: string; svg: string }`
  - Cookie `escaneo` (`httpOnly`, `sameSite: lax`, 10 minutos) con el pasante firmado; `readScan(now?: Date): Promise<string | null>` devuelve su id.
  - `landing(): Promise<"/verificar" | "/inicio">`, según haya un escaneo vigente.

- [ ] **Step 1:** Pruebas unitarias: un texto firmado se lee hasta los 60 s y no a los 61; no sirve con otro propósito, otro secreto, una letra cambiada, vacío, ni fechado en el futuro. Las imágenes de dos QR con 30 s de diferencia son distintas, y `qr/decode.js` lee de la imagen la misma `url`. Verlas fallar, implementar, verlas pasar.
- [ ] **Step 2:** Pruebas e2e:
  - el pasante toca **Mostrar mi QR** y ve su nombre y el código; al pasar 30 s (reloj simulado) cambia;
  - sin internet por más de 60 s el código se oculta y dice `Sin conexión. Tu QR volverá cuando regrese el internet.`;
  - los otros roles terminan en `/sin-permiso` y `/api/qr` les responde 401;
  - sin sesión, abrir la dirección del QR lleva a ingresar y, después de entrar, a `/verificar`. Lo mismo si además debe cambiar su clave temporal;
  - con el QR vencido se llega a `/verificar` con `El QR ya venció. Pide al pasante que lo muestre de nuevo.`
- [ ] **Step 3:** Verlas fallar. Implementar: `/qr/[token]` comprueba, guarda la cookie y redirige a `/verificar`; con un QR inválido borra la cookie anterior. El proxy deja pasar `/qr/`. La imagen va en blanco y negro con margen, también en modo oscuro. Correr → pasan.
- [ ] **Step 4:** Commit: `feat: qr del pasante`.

### Task 3: Verificación rápida

**Files:** Create: `src/server/verifications.ts`, `src/app/verificar/{page,actions,verify-card}.tsx|ts`, migración `0006`. Modify: `src/db/schema.ts`, `src/server/attendance.ts`, `src/app/inicio/{page,mark-panel,home-state}.tsx|ts`. Test: `tests/integration/verifications.test.ts`, `tests/e2e/verify.spec.ts`

**Interfaces:**
- Consumes: `readScan`.
- Produces:
  - `verifications`: `id`, `mark_id`, `verifier_id`, `verified_at`; único `(mark_id, verifier_id)`.
  - `getScanned(internId: string, viewerId: string, now?: Date): Promise<{ name: string; areaName: string; last: MarkView | null; verifiedAt: Date | null } | null>`
  - `verify(verifierId: string, internId: string, now?: Date): Promise<{ at: Date }>`
  - `MarkView` agrega `verifiedBy: string[]`.

- [ ] **Step 1:** Pruebas de integración: se une a la última marca de **hoy**; verificar dos veces, también a la vez, deja una fila con la primera hora; dos personas dejan dos; tras una marca nueva se puede verificar otra vez; sin marca hoy lanza `"Ana todavía no marcó hoy. Pídele que marque primero."`; verificarse a sí mismo o a una cuenta desactivada se rechaza. Verlas fallar, implementar, verlas pasar.
- [ ] **Step 2:** Pruebas e2e en 375×812:
  - un funcionario escanea, ve nombre, área y `Llegada a las 08:02`, toca **Verificar** y ve `Verificado a las 08:05`; el pasante ve `verificó Luis`;
  - sin marca de hoy ve el aviso y **Actualizar**, sin botón de verificar;
  - administrador, observador y pasante ven `/sin-permiso`;
  - entrar a `/verificar` sin escaneo explica cómo escanear;
  - escaneo de hace 11 minutos: **Verificar** responde `Pasó mucho tiempo. Escanea el QR de nuevo.`
- [ ] **Step 3:** Verlas fallar. Implementar. La acción toma al pasante de la cookie firmada, nunca del formulario. El inicio del funcionario explica: `Abre la cámara de tu celular y apunta al QR del pasante.` Correr → pasan.
- [ ] **Step 4:** Commit: `feat: verificación rápida`.

### Task 4: Reglas de la revisión

**Files:** Create: `src/server/review.ts`, migración `0007`. Modify: `src/db/schema.ts`, `src/lib/day.ts`. Test: `tests/unit/day.test.ts`, `tests/integration/review.test.ts`

**Interfaces:**
- Consumes: `syncWorkdays`, `toSegments`.
- Produces:
  - `reviews`: `id`, `workday_id`, `supervisor_id`, `decision` (`accept | observe | absent | justify | reopen`), `reason` (`late | absent | left-early | other`, nulo), `comment`, `created_at`, `response`, `responded_at`.
  - `REASON_LABELS`: `Llegó tarde`, `No vino`, `Se fue antes`, `Otro`.
  - `allowedDecisions(status: ReviewStatus, day: { hasMarks: boolean }): Decision[]`
  - `type DayRef = { id: string; version: number }`
  - `type ReviewDay = DayRef & { date: string; status: ReviewStatus; segments: Segment[]; marks: MarkView[]; minutes: number; schedule: { startTime: string; endTime: string }[]; description: string | null; complete: boolean; corrected: boolean; lastReview: { decision; reason; comment; response; by: string } | null }`
  - `listReviewable(supervisorId, now?): Promise<{ internId: string; name: string; areaName: string; pending: number; answered: number; reviewedThrough: string | null }[]>`
  - `getReview(supervisorId, internId, now?): Promise<{ name: string; days: ReviewDay[]; reviewedThrough: string | null } | null>`; `null` si no está asignado.
  - `acceptAll(supervisorId, internId, seen: DayRef[], now?): Promise<{ accepted: number; changed: number }>`
  - `decide(supervisorId, internId, days: DayRef[], input: { decision: Decision; reason?: Reason; comment?: string }, now?): Promise<void>`

- [ ] **Step 1:** Prueba unitaria de `allowedDecisions`, caso por caso:

```
pending   con marcas   → accept, observe
pending   sin marcas   → absent, justify, observe
observed  con marcas   → accept, absent, justify
observed  sin marcas   → absent, justify
answered               → igual que observed
accepted, absent, justified → reopen
```

- [ ] **Step 2:** Pruebas de integración:
  - permisos: asignado directo y por área pueden; no asignado, asignación retirada y observador reciben `null` o `"Este pasante ya no está asignado a ti."`;
  - la lista trae los días sin cerrar hasta ayer, también sin registro y fines de semana con marcas; hoy no;
  - `acceptAll` cierra los completos y deja sin registro, sin salida, observados y respondidos;
  - un día cuya versión cambió después de verlo no se acepta y cuenta en `changed`; un día que no estaba en `seen` no se toca;
  - dos supervisores a la vez: un solo cierre, y `decide` lanza `"Un día cambió mientras lo revisabas. Mira la lista de nuevo."`;
  - `observe` exige motivo; `other` exige comentario; `reopen` exige comentario y devuelve el día a `pending`;
  - una decisión no permitida, o de un día de otro pasante, se rechaza y no cambia ninguno de los enviados;
  - `reviewedThrough` es el último día mostrado antes del primero sin cerrar, y `null` si el primero está abierto;
  - cada día cambiado deja una fila en `reviews` y otra en `audit_logs`.
- [ ] **Step 3:** Verlas fallar, implementar, verlas pasar. Comentarios hasta 500 caracteres. Cada cambio suma 1 a `version`.
- [ ] **Step 4:** Commit: `feat: reglas de la revisión`.

### Task 5: Respuestas y correcciones

**Files:** Create: `src/lib/correction.ts`, `src/server/corrections.ts`, migración `0008`. Modify: `src/db/schema.ts`, `src/server/{attendance,review}.ts`. Test: `tests/unit/correction.test.ts`, `tests/integration/corrections.test.ts`

**Interfaces:**
- Produces:
  - `corrections`: `id`, `workday_id`, `proposed` jsonb, `reason`, `status` (`pending | accepted | rejected`), `created_at`, `decided_by`, `decided_at`, `comment`. Índice único parcial: una `pending` por día.
  - `marks`: agrega `correction_id` y `voided_by`, ambos hacia `corrections`; `device_id` pasa a aceptar nulo.
  - `type Proposed = { start: string; end: string | null }[]`
  - `validateProposed(proposed: Proposed, current: Proposed): string | null`
  - `respond(internId, day: DayRef, text: string | null, now?): Promise<void>`; `null` significa *es correcto*.
  - `requestCorrection(internId, date: string, input: { proposed: Proposed; reason: string }, now?): Promise<void>`
  - `decideCorrection(supervisorId, correctionId: string, input: { accept: boolean; comment?: string }, now?): Promise<void>`
  - `ReviewDay` agrega `correction: { id: string; proposed: Proposed; reason: string } | null`.

- [ ] **Step 1:** Pruebas unitarias de `validateProposed`: acepta mañana y tarde, y una lista vacía; rechaza tramos cruzados o desordenados, salida antes de la entrada, hora inválida, un tramo abierto que no sea el último, más de 6 tramos, y una propuesta igual a lo actual (`"No cambiaste ninguna hora."`).
- [ ] **Step 2:** Pruebas de integración:
  - `respond` pasa de `observed` a `answered` y guarda el texto; en otro estado lanza `"Este día ya no espera una respuesta."`;
  - corregir un `observed` lo pasa a `answered`; un `pending` sigue `pending`; en ambos sube `version`;
  - se puede pedir para un día sin registro y para un domingo sin fila; hoy lanza `"Podrás corregir este día desde mañana."`; futuro, cerrado, anterior a la cuenta o con otra pendiente se rechazan;
  - al aceptar: una marca con la misma hora se conserva **la misma** (con sus segundos, ubicación y verificaciones), las demás quedan con `voided_by`, y las nuevas llevan `correction_id` y sin ubicación;
  - el día corregido vuelve a contar en `acceptAll`, y mientras la corrección está pendiente, no; `decide` sobre ese día lanza `"Resuelve primero la corrección de ese día."`;
  - rechazar no toca las marcas; decidir dos veces a la vez aplica una;
  - solo decide un supervisor asignado; el pasante no puede decidir ni pedir por otro;
  - `getToday`, `getMonth` y `getReview` ignoran las marcas anuladas.
- [ ] **Step 3:** Verlas fallar, implementar, verlas pasar. Las horas propuestas se convierten con la zona `-04:00`. Commit: `feat: respuestas y correcciones`.

### Task 6: Pantallas del supervisor

**Files:** Create: `src/app/revision/{page.tsx,actions.ts}`, `src/app/revision/[id]/page.tsx`, `src/components/review-panel.tsx`. Modify: `src/app/verificar/page.tsx`, `src/app/inicio/page.tsx`, `src/components/app-shell.tsx`. Test: `tests/e2e/review.spec.ts`

**Interfaces:**
- Consumes: `listReviewable`, `getReview`, `acceptAll`, `decide`, `decideCorrection`.
- Produces: `/revision` y `/revision/[id]?mes=AAAA-MM`; `<ReviewPanel internId review />`, que también usa `/verificar`.

- [ ] **Step 1:** Pruebas e2e en 375×812, con una semana sembrada en el mes pasado:
  - **Revisión** lista sus pasantes con cuántos días esperan; los que tienen respuestas van primero;
  - **Aceptar todo** pide confirmar con el número (`Se aceptarán 3 días.`) y deja a la vista los días sin registro y sin salida;
  - elegir dos días, **Observar**, motivo `Llegó tarde` → pasan a `Observado`;
  - un día sin registro se cierra con **No vino** o **Justificado**;
  - el pasante responde mientras la lista está abierta: **Aceptar todo** avisa `Un día cambió mientras lo revisabas` y la lista se actualiza;
  - una corrección muestra antes y después, con **Aceptar corrección** y **Rechazar**;
  - ver un mes, reabrir un día cerrado con motivo;
  - escanear el QR de un asignado muestra **Verificar** arriba y la revisión debajo; el de uno no asignado, solo **Verificar**;
  - la página de un pasante no asignado responde *no encontrada*; sin desplazamiento horizontal.
- [ ] **Step 2:** Verlas fallar. Implementar sobre fondo liso. Cada día muestra fecha, tramos, horario de ese día, ubicación, quién verificó, lo que escribió el pasante y si fue corregido. Los botones nombran el día para lectores de pantalla (`No vino, miércoles 6`), y tras decidir el foco queda en la lista. Sin pendientes: `Todo revisado hasta el viernes 8.`
- [ ] **Step 3:** Correr → pasan. Revisar capturas en celular y PC, claro y oscuro. Commit: `feat: revisión del supervisor`.

### Task 7: Pantallas del pasante

**Files:** Create: `src/app/asistencia/[fecha]/{page,actions,response-form,correction-form}.tsx|ts`. Modify: `src/app/asistencia/page.tsx`, `src/app/inicio/{page,mark-panel,home-state}.tsx|ts`. Test: `tests/e2e/corrections.spec.ts`

**Interfaces:**
- Consumes: `respond`, `requestCorrection`, `validateProposed`.
- Produces: `/asistencia/AAAA-MM-DD`, con el detalle de un día propio.

- [ ] **Step 1:** Pruebas e2e:
  - con un día observado, el inicio dice `Tu supervisor tiene una pregunta sobre el martes 5` y lleva al día, sin tapar el botón de marcar; ahí ve el motivo, el comentario y quién lo escribió;
  - toca **Es correcto**, o escribe una explicación → `Respondido`;
  - corrige una salida olvidada: agrega la hora y el motivo → `Corrección pedida`; el supervisor la acepta y el historial dice `Corregido`;
  - quita una marca equivocada;
  - si falla la conexión, el formulario conserva lo escrito;
  - un día cerrado no ofrece corregir y explica que el supervisor puede reabrirlo;
  - una fecha inválida, futura o `2027-02-30` responde *no encontrada*;
  - el historial muestra el estado de cada día y enlaza a su detalle.
- [ ] **Step 2:** Verlas fallar, implementar, verlas pasar. Commit: `feat: respuestas y correcciones del pasante`.

### Task 8: Cierre

**Files:** Modify: `README.md`, `docs/{guia-diaria,despliegue}.md`

- [ ] **Step 1:** README: cómo funcionan el QR y la revisión, con capturas y la tabla de estados. Guía diaria: cómo probar con varias cuentas y en qué quedamos. Despliegue: cambiar `BETTER_AUTH_SECRET` cierra las sesiones e invalida los QR abiertos.
- [ ] **Step 2:** Recorrido completo en una sola prueba e2e: marcar, escanear, verificar, observar, responder, corregir, aceptar.
- [ ] **Step 3:** A la vez `lint`, `typecheck`, `test:unit` y `test:integration`; luego `build` y `test:e2e`; luego la imagen de Docker con una base temporal. Probar las migraciones sobre una copia de datos de la etapa 2, no solo desde cero. Todo sin errores.
- [ ] **Step 4:** Commit: `docs: etapa 3`.

## Comprobación con el usuario

Necesita la dirección publicada con HTTPS:

- Escanear con la cámara de un Android y un iPhone, con brillo bajo y desde dos metros.
- En iPhone, la aplicación instalada y el navegador guardan sesiones separadas: el funcionario debe ingresar una vez en el navegador que abre la cámara.
- Una semana de prueba con un supervisor: ¿revisar a un pasante le toma menos de un minuto?

## Para la etapa 4

- Atrasos, faltas y horas de más o de menos se calculan con el `schedule` guardado en cada día.
- El observador y el administrador todavía no ven la revisión.
