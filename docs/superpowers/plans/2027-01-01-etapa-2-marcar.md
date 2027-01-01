# Etapa 2 – Marcar: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un pasante marca su llegada y su salida desde el celular en un toque, con hora del servidor y ubicación aproximada, y consulta sus días y horas por mes.

**Architecture:** Igual que la etapa 1: pantalla → acción de servidor con `requireUser` → función de `src/server/` que tiene las reglas. Los cálculos de tramos, horas y distancia son funciones puras en `src/lib/`, para reutilizarlos en la revisión y los informes. Cada marca lleva un identificador creado en el celular: reenviarla tras un corte devuelve la misma marca.

**Tech Stack:** el de la etapa 1, sin librerías nuevas. Motion se usa por primera vez aquí.

**Spec:** `docs/superpowers/specs/2026-12-31-asistencia-pasantes-design.md`, secciones 3 (Marcar, Horarios), 4, 6, 7 y 8.

## Global Constraints

Siguen vigentes las de `2026-12-31-etapa-1-base.md`. Además:

- La hora de la marca es la del servidor. Nunca se acepta ni se guarda la del celular.
- **Ningún resultado de ubicación impide marcar**, ni trabajar fuera de horario, en feriado o fuera de las fechas del pasante.
- Las coordenadas del pasante no se guardan ni se escriben en registros: solo distancia redondeada a 10 m, precisión y resultado.
- Ubicación, red y dispositivo son **pistas que envía el celular**, no pruebas. Ningún texto de la pantalla afirma lo contrario.
- Tono neutro: no aparecen "falta", "atraso" ni colores de error por un día incompleto. Los atrasos son de la etapa 4.
- El día es el de `America/La_Paz`. Ningún tramo cruza la medianoche.
- Cada migración solo agrega tablas y se aplica enseguida a la base de desarrollo (`npm run db:migrate`), para no romper el sistema que está abierto.
- Las pruebas de integración reciben `now` como parámetro; no dependen de la hora real.

## Decisiones de este plan que el diseño no fijaba

| Decisión | Motivo |
|---|---|
| El botón depende de la última marca **de hoy** | Si ayer olvidó salir, hoy debe ver "Llegué" |
| Entre dos marcas debe pasar 1 minuto | Un toque doble no convierte la llegada en salida |
| La salida se marca primero y "¿Qué hiciste hoy?" viene después | Escribir no retrasa la hora |
| "Sin registro" cuenta desde la fecha de inicio o la de creación de la cuenta, la más tardía | Nadie ve vacíos de antes de que existiera el sistema |
| Sin oficina configurada no se pide ubicación | Pedirla no serviría de nada |
| Las horas se cuentan en minutos enteros, como se ven | 08:02 a 12:05 siempre suma 4 h 3 min |
| El estado de revisión del día no se crea aún | Nadie puede revisar hasta la etapa 3 |

## Review Focus

1. **Se corta el internet justo al marcar y el pasante vuelve a tocar:** queda una sola marca, con la hora del primer intento que llegó (Tareas 4 y 5).
2. **El pasante no responde al permiso de ubicación, o el GPS no contesta:** puede marcar igual, sin esperar más de lo fijado (Tarea 5).
3. **Página abierta desde ayer, o en dos pestañas:** no se crea una marca del tipo equivocado; se explica y se actualiza (Tareas 4 y 5).
4. **Marca cerca de la medianoche de La Paz:** cae en el día correcto aunque en UTC ya sea otro (Tarea 4).
5. **Cuenta de pasante sin área ni horario:** ve qué hacer, no un error (Tareas 4 y 5).

## Estructura de archivos

```
src/lib/location.ts                distancia y resultado (puro)
src/lib/workday.ts                 tramos, horas y mes (puro)
src/lib/locate.ts                  pedir la ubicación con límite de tiempo
src/server/office.ts               ubicación y redes de la oficina
src/server/attendance.ts           marcar, día de hoy, descripción e historial
src/server/request-info.ts         dirección de red y dispositivo
src/app/admin/oficina/             pantalla de la oficina
src/app/inicio/mark-panel.tsx      reloj, botón y confirmación
src/app/inicio/actions.ts
src/app/asistencia/page.tsx        historial del pasante
src/app/manifest.ts, public/icono-*.png
```

---

### Task 1: Corregir cuentas e historial completo

Pendientes de la etapa 1.

**Files:** Modify: `src/server/accounts.ts`, `src/server/organization.ts`, `src/app/admin/cuentas/actions.ts`, `src/app/admin/cuentas/[id]/page.tsx`. Create: `src/app/admin/cuentas/[id]/details-form.tsx`. Test: `tests/integration/{accounts,organization}.test.ts`, `tests/e2e/accounts.spec.ts`

**Interfaces:**
- Produces: `updateAccount(actorId: string, userId: string, input: { name: string; email: string; role: Role }): Promise<void>`

- [ ] **Step 1:** Pruebas de integración:
  - cambia nombre y correo (`" ANA@ejemplo.test "` se guarda `ana@ejemplo.test`); ingresa con el correo nuevo y no con el anterior; `audit_logs` guarda `account.update` con antes y después;
  - un correo ya usado lanza el mismo mensaje que `createAccount`;
  - cambia el rol de una cuenta sin datos de pasante ni asignaciones;
  - con datos de pasante o asignaciones, cambiar el rol lanza `"Esta cuenta ya tiene datos de su rol. Desactívala y crea otra."`, pero nombre y correo sí se guardan si el rol es el mismo;
  - cambiar el propio rol lanza `"No puedes cambiar tu propio rol."`;
  - dos administradores que se quitan el rol mutuamente a la vez: queda al menos uno activo;
  - renombrar un feriado guarda el nombre anterior en `before`.
- [ ] **Step 2:** `npm run test:integration` → fallan por `updateAccount` inexistente y `before` nulo.
- [ ] **Step 3:** Implementar. Reutilizar la validación de `createAccount` y el bloqueo de administradores de `setAccountActive`; bloquear además la fila de la cuenta, como hacen `saveIntern` y `setAssignments`. En `saveHoliday` y `saveIntern`, leer `before` dentro de la transacción y después del bloqueo.
- [ ] **Step 4:** Correr → pasan.
- [ ] **Step 5:** Prueba e2e: la administradora corrige el correo de Ana y Ana ingresa con el nuevo. Verla fallar, crear el formulario **Datos de la cuenta** con `useFormAction`, verla pasar. En la cuenta propia, el rol no se puede elegir.
- [ ] **Step 6:** Commit: `feat: corregir datos de una cuenta`.

### Task 2: Ubicación de la oficina

**Files:** Create: `src/lib/location.ts`, `src/server/office.ts`, `src/server/request-info.ts`, `src/app/admin/oficina/{page,actions,office-form}.tsx|ts`, migración `0003`. Modify: `src/db/schema.ts`, `src/components/app-shell.tsx`, `src/app/inicio/page.tsx`, `tests/integration/helpers.ts`. Test: `tests/unit/location.test.ts`, `tests/integration/office.test.ts`, `tests/e2e/office.spec.ts`

**Interfaces:**
- Produces:
  - Tabla `office`: una sola fila (`id` = 1 por `check`), `latitude`, `longitude`, `radius_meters`, `networks text[]`.
  - `type Position = { latitude: number; longitude: number; accuracy: number }`
  - `type LocationResult = "office" | "far" | "imprecise" | "none"`; `LOCATION_LABELS`: `en oficina`, `lejos`, `ubicación imprecisa`, `sin ubicación`.
  - `locateMark(office: { latitude: number; longitude: number; radiusMeters: number }, position: Position | null): { result: LocationResult; distanceMeters: number | null; accuracyMeters: number | null }`
  - `parseCoordinates(text: string): { latitude: number; longitude: number } | null`
  - `isOfficeNetwork(ip: string | null, networks: string[]): boolean | null`
  - `getOffice(): Promise<Office | null>`; `saveOffice(actorId, { coordinates: string; radiusMeters: number; networks: string[] }): Promise<void>`
  - `clientIp(headers: Headers): string | null`

- [ ] **Step 1:** Pruebas unitarias, con oficina en `-16.5, -68.13` y radio 100:

```ts
at(-16.5, 20)    // { result: "office", distanceMeters: 0, accuracyMeters: 20 }
at(-16.501, 50)  // { result: "imprecise", distanceMeters: 110, accuracyMeters: 50 }
at(-16.51, 50)   // { result: "far", distanceMeters: 1110, accuracyMeters: 50 }
at(-16.5, 500)   // { result: "imprecise", distanceMeters: 0, accuracyMeters: 500 }
locateMark(office, null) // { result: "none", distanceMeters: null, accuracyMeters: null }
```

  `parseCoordinates`: acepta `"-16.5, -68.13"` (como lo copia un mapa); rechaza `""`, `"-16.5"`, `"-91, 0"` y `"abc, 1"`.
  `isOfficeNetwork`: igual en IPv4, también escrita `::ffff:200.87.1.2`; en IPv6 coincide el mismo `/64`; lista vacía o `ip` nula → `null`.
  `clientIp`: una dirección → esa; varias, ninguna o inválida → `null`.
- [ ] **Step 2:** `npm run test:unit` → fallan por módulos inexistentes.
- [ ] **Step 3:** Implementar con esta regla, y `BlockList` de `node:net` para las redes:

```
lejos       si distancia − precisión > radio
en oficina  si distancia ≤ radio y precisión ≤ 150
imprecisa   en los demás casos
```

- [ ] **Step 4:** Correr → pasan.
- [ ] **Step 5:** Pruebas de integración: guardar dos veces deja una fila y dos registros `office.save`; radio fuera de 30 a 1000 lanza `"El radio va de 30 a 1000 metros."`; coordenadas inválidas lanzan `"Pega las coordenadas como aparecen en el mapa: -16.5, -68.13"`; red inválida lanza `"Esa dirección de internet no es válida."`. Verlas fallar, crear tabla y funciones, agregar `office` a `resetDb`, verlas pasar.
- [ ] **Step 6:** Prueba e2e: la administradora guarda la oficina, recarga y ve los valores; un supervisor termina en `/sin-permiso`. Verla fallar.
- [ ] **Step 7:** Pantalla **Oficina** en el menú del administrador: coordenadas, radio (100 al inicio), redes, y los botones **Usar mi ubicación actual** y **Agregar esta conexión**. Texto de ayuda: la red es opcional y puede cambiar si el proveedor de internet la cambia. Correr → pasa.
- [ ] **Step 8:** Commit: `feat: ubicación de la oficina`.

### Task 3: Tramos y horas

**Files:** Create: `src/lib/workday.ts`. Modify: `src/lib/time.ts`. Test: `tests/unit/workday.test.ts`, `tests/unit/time.test.ts`

**Interfaces:**
- Consumes: `ScheduleBlock` de `src/lib/schedule.ts`.
- Produces:
  - `laPazTime(date: Date): string` → `"08:02"`
  - `type MarkKind = "in" | "out"`; `type Mark = { kind: MarkKind; at: Date }`
  - `type Segment = { start: string; end: string | null; minutes: number | null }`
  - `toSegments(marks: Mark[]): Segment[]`
  - `formatDuration(minutes: number): string`
  - `type DayStatus = "complete" | "working" | "missing-exit" | "no-record" | "holiday"`
  - `type Day = { date: string; status: DayStatus; segments: Segment[]; minutes: number; holiday: string | null }`
  - `monthDays(input: { month: string; today: string; from: string; to: string | null; schedule: ScheduleBlock[]; holidays: Map<string, string>; marks: Map<string, Mark[]> }): Day[]`, del más reciente al más antiguo.

- [ ] **Step 1:** Pruebas de tramos:
  - 08:02:50 a 12:05:10 son 243 minutos y se escribe `4 h 3 min`; `60` → `1 h`; `45` → `45 min`; `0` → `0 min`;
  - mañana y tarde dan dos tramos y suman;
  - una entrada sin salida da `end: null` y suma 0.
- [ ] **Step 2:** Pruebas del mes `2027-01`, con hoy `2027-01-13`, horario de lunes a viernes y feriado el 1:
  - un laborable pasado sin marcas es `no-record`; un sábado sin marcas no aparece; un sábado con marcas sí;
  - el 1 es `holiday` con su nombre; un feriado con marcas conserva sus horas;
  - hoy sin marcas no aparece; hoy con entrada abierta es `working`; ayer con entrada abierta es `missing-exit`;
  - ningún `no-record` ni `holiday` sin marcas antes de `from`, después de `to` ni en el futuro; las marcas fuera de esas fechas sí aparecen;
  - febrero de 2028 llega al 29.
- [ ] **Step 3:** `npm run test:unit` → fallan. Implementar tratando las fechas como texto `AAAA-MM-DD` en UTC, sin la zona del equipo. Correr también con `TZ=Asia/Tokyo` → pasan en ambos casos.
- [ ] **Step 4:** Commit: `feat: cálculo de tramos y horas`.

### Task 4: Registrar marcas

**Files:** Create: `src/server/attendance.ts`, migración `0004`. Modify: `src/db/schema.ts`. Test: `tests/integration/attendance.test.ts`

**Interfaces:**
- Consumes: `getOffice`, `locateMark`, `isOfficeNetwork`, `laPazDate`, `laPazTime`, `monthDays`.
- Produces:
  - `workdays`: `id`, `intern_id`, `date`, `description`; único `(intern_id, date)`.
  - `marks`: `id`, `workday_id`, `kind`, `marked_at`, `location` (nulo si no hay oficina), `distance_meters`, `accuracy_meters`, `office_network` (nulo si no se puede saber), `device_id`, `request_id` único.
  - `type MarkView = { kind: MarkKind; at: Date; location: LocationResult | null; officeNetwork: boolean | null }`
  - `mark(internId: string, input: { kind: MarkKind; requestId: string; position: unknown; ip: string | null; deviceId: string }, now?: Date): Promise<MarkView>`
  - `getToday(internId: string, now?: Date): Promise<{ next: MarkKind; marks: MarkView[]; description: string | null } | null>`; `null` si faltan los datos del pasante.
  - `setDescription(internId: string, text: string, now?: Date): Promise<void>`
  - `getMonth(internId: string, month: string, now?: Date): Promise<{ days: Day[]; minutes: number } | null>`

- [ ] **Step 1:** Pruebas de `mark`:
  - llegada y luego salida; `getToday` pasa de `next: "in"` a `"out"` y de nuevo a `"in"`;
  - el mismo `requestId` enviado dos veces, también a la vez, deja una marca y devuelve la hora original, aunque el segundo llegue 5 minutos después;
  - cinco llegadas a la vez con distinto `requestId` dejan una marca;
  - un `requestId` de otro pasante no devuelve ni cambia la marca ajena;
  - otra llegada seguida lanza `"Ya marcaste tu llegada a las 08:02."`; una salida sin llegada lanza `"Hoy todavía no marcaste tu llegada."`;
  - una salida 59 s después lanza `"Acabas de marcar tu llegada. Espera un minuto para marcar la salida."`; a los 60 s se acepta;
  - `2027-01-06T03:59:00Z` cae el 5 y `2027-01-06T04:00:00Z` cae el 6; una entrada abierta ayer deja hoy `next: "in"`;
  - sin datos de pasante lanza `"Faltan datos en tu cuenta. Pide al administrador que los complete."`;
  - feriado, domingo y fecha posterior al final del pasante se aceptan.
- [ ] **Step 2:** Pruebas de ubicación: con oficina guarda resultado y distancia; sin oficina guarda `null`; una posición inválida (`{ latitude: "x" }`, `NaN`, precisión negativa) se guarda como `none` y **no impide marcar**; ninguna columna contiene las coordenadas enviadas.
- [ ] **Step 3:** Pruebas de lo demás: `setDescription` recorta espacios, admite hasta 500 caracteres, vacío la borra, y sin marcas hoy lanza `"Marca tu llegada antes de escribir."`. `getMonth` no muestra marcas de otro pasante, usa como `from` la fecha más tardía entre inicio y creación de la cuenta, y suma solo tramos completos.
- [ ] **Step 4:** `npm run test:integration` → fallan. Implementar. `mark` corre en una transacción: bloquear la fila de `interns` con `FOR UPDATE`, buscar el `requestId`, comprobar la última marca de hoy, insertar. Correr → pasan.
- [ ] **Step 5:** Commit: `feat: registro de marcas`.

### Task 5: Pantalla para marcar

**Files:** Create: `src/lib/locate.ts`, `src/app/inicio/{actions.ts,mark-panel.tsx,description-form.tsx}`. Modify: `src/app/inicio/page.tsx`, `src/server/request-info.ts`, `src/hooks/use-form-action.ts`, `tests/e2e/helpers.ts`. Test: `tests/unit/locate.test.ts`, `tests/e2e/mark.spec.ts`

**Interfaces:**
- Consumes: `mark`, `getToday`, `setDescription`, `attempt`.
- Produces:
  - `locate(source: { geolocation?: Geolocation; permissions?: Permissions }, skip: AbortSignal): Promise<Position | null>`; nunca lanza.
  - `deviceId(): Promise<string>`: lee o crea la cookie `dispositivo` (`httpOnly`, `sameSite: lax`, `secure` con HTTPS, 1 año).
  - `attempt(action, lostMessage?)`: permite otro mensaje cuando no llega la respuesta.
  - e2e: `seedIntern(name: string)`, `seedOffice()`.

- [ ] **Step 1:** Pruebas unitarias de `locate` con reloj simulado: devuelve la posición; con permiso ya dado se rinde a los 8 s; con permiso por responder se rinde a los 30 s; denegada, sin soporte o `skip` abortado → `null` enseguida. Verlas fallar, implementar, verlas pasar.
- [ ] **Step 2:** Pruebas e2e en 375×812, con la oficina sembrada:
  - con ubicación en la oficina: toca **Llegué**, ve `Llegada registrada` con la hora y `en oficina`, y el botón pasa a **Me voy**;
  - sin permiso: marca igual y ve `sin ubicación`;
  - permiso sin responder (`getCurrentPosition` simulado que nunca contesta): **Marcar sin ubicación** termina la marca;
  - toque doble: una sola marca en la base;
  - la respuesta se pierde después de guardarse (interceptar la petición, dejarla llegar y abortar la respuesta): ve `No pudimos confirmar tu marca. Toca de nuevo: no se duplicará.`; al tocar de nuevo hay una sola marca;
  - otra pestaña ya marcó la llegada: ve el aviso y el botón cambia a **Me voy**;
  - salida (con la llegada movida 2 minutos atrás en la base): ve `Salida registrada`, escribe qué hizo, recarga y sigue ahí;
  - pasante sin datos: ve `Faltan datos en tu cuenta` y ningún botón de marcar;
  - el `/inicio` de los otros cuatro roles no tiene botón de marcar;
  - sin desplazamiento horizontal.
- [ ] **Step 3:** `npm run build && npx playwright test mark` → fallan porque no existe el botón.
- [ ] **Step 4:** Implementar `/inicio` del pasante según `docs/diseno/estilo-a.html`: cielo a pantalla completa, reloj grande y botón blanco.
  - Las acciones empiezan con `requireUser("intern")` y toman el pasante de la sesión, nunca de los datos enviados.
  - El reloj parte de la hora del servidor y avanza con `performance.now()`. Al volver a la página (`visibilitychange`) se actualizan los datos.
  - El `requestId` se crea al tocar y se conserva hasta recibir respuesta del servidor.
  - Mientras busca la ubicación el botón dice `Buscando tu ubicación…` y aparece **Marcar sin ubicación**.
  - La confirmación usa Motion y `role="status"`. El botón no espera a la animación, y con movimiento reducido no hay desplazamiento.
  - Debajo, los tramos de hoy y este texto: `Tu ubicación se pide solo al marcar. Guardamos la distancia aproximada a la oficina, no el punto exacto.`
  - Ante un rechazo del servidor se muestra el mensaje y se actualiza la página.
- [ ] **Step 5:** Correr → pasan. Revisar capturas a las 6, 8, 13, 18 y 22 h en celular y PC: el texto se lee bien en todas.
- [ ] **Step 6:** Commit: `feat: pantalla para marcar`.

### Task 6: Historial del pasante

**Files:** Create: `src/app/asistencia/page.tsx`. Modify: `src/components/app-shell.tsx`. Test: `tests/e2e/history.spec.ts`

**Interfaces:**
- Consumes: `getMonth`, `formatDuration`.
- Produces: `/asistencia?mes=AAAA-MM`, solo para pasantes; enlace **Mi asistencia** en su menú.

- [ ] **Step 1:** Pruebas e2e: muestra los días con sus tramos y el total del mes; un laborable sin marcas dice `Sin registro`; una entrada abierta de ayer dice `Sin salida`; **Mes anterior** cambia el mes; `?mes=basura` y un mes futuro muestran el actual; un supervisor termina en `/sin-permiso`; sin desplazamiento horizontal en 375 px. Los datos se siembran con fechas relativas a hoy. Verlas fallar.
- [ ] **Step 2:** Implementar sobre fondo liso, con una lista por día y el total arriba. Mes sin datos: `No hay registros en enero de 2027.` **Mes siguiente** no aparece en el mes actual.
- [ ] **Step 3:** Correr → pasan. Commit: `feat: historial del pasante`.

### Task 7: Instalable y cierre

**Files:** Create: `src/app/manifest.ts`, `public/icono-{192,512,maskable-512}.png`, `src/app/apple-icon.png`. Modify: `README.md`, `docs/despliegue.md`, `src/app/layout.tsx`. Test: `tests/e2e/install.spec.ts`

- [ ] **Step 1:** Prueba e2e: sin sesión, el manifiesto enlazado desde `/ingresar` responde 200 con `start_url: "/inicio"` y `display: "standalone"`, y cada icono responde 200 con las medidas que declara. Verla fallar.
- [ ] **Step 2:** Crear manifiesto e iconos: el Illimani sobre azul noche, **sin logotipo de la institución**. Sin service worker, porque sin internet no se puede marcar. Correr → pasa.
- [ ] **Step 3:** README: cómo se marca, qué se guarda, qué no prueba, y captura de la pantalla. `docs/despliegue.md`: la ubicación exige HTTPS, cómo configurar la oficina, y que con varios proxies la red queda sin comprobar.
- [ ] **Step 4:** Correr a la vez `lint`, `typecheck`, `test:unit` y `test:integration`; luego `build` y `test:e2e`; luego la imagen de Docker con una base temporal. Todo sin errores.
- [ ] **Step 5:** Commit: `feat: web instalable y documentación de la etapa 2`.

## Comprobación con el usuario

Necesita la dirección publicada con HTTPS, porque el navegador del celular no da la ubicación por HTTP:

- Android e iPhone reales: permiso aceptado, denegado, e instalación en la pantalla de inicio.
- Dentro de la oficina, en ambos pisos, con WiFi y con datos móviles: anotar resultado y precisión, y ajustar el radio.

## Para la etapa 3

- Los horarios no guardan versiones: al cambiar uno, los "sin registro" pasados se recalculan con el horario nuevo. La revisión debe **fijar** los días pendientes antes de que alguien los cierre.
- Allí se agregan el estado del día y la anulación de marcas por corrección. Hasta entonces, una marca equivocada no se puede corregir.
