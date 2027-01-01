# Aspecto nuevo: plan de programación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Llevar el estilo aprobado (Illimani según la hora y el clima, parallax, menú lateral, paneles nuevos) a todas las pantallas sin cambiar lo que hace el sistema.

**Architecture:** Los fondos se preparan antes con un script y se guardan como WebP en `public/fondos`. El servidor elige el fondo por hora y clima; un componente cliente lo mueve con `transform`. Las pantallas reutilizan los datos actuales; solo el inicio del pasante y el del equipo piden algo más al servidor.

**Tech Stack:** Next.js 16.5, React 19, Tailwind 4, motion, lucide-react, sharp (solo en el script), Vitest, Playwright.

**Spec:** [2027-01-01-aspecto-design.md](../specs/2027-01-01-aspecto-design.md). La muestra está en `.superpowers/aspecto/demo`.

## Global Constraints

- Leer la guía de `node_modules/next/dist/docs/` de cada API de Next antes de usarla.
- Textos en español de Bolivia; nombres de código en inglés. No cambian los textos que las pruebas ya comprueban: «Hola, Ana», «Llegué», «Me voy».
- Los colores `--day-*` no cambian.
- Contraste mínimo 4,5:1 en texto sobre foto y 3:1 en números grandes.
- Sin desplazamiento lateral a 320 px. «Llegué» visible sin bajar a 360 × 640.
- Peso de un fondo: menos de 250 KB en celular y 550 KB en computadora, sumando sus dos capas.
- Parallax solo en el ingreso y el inicio. Nada se mueve con `prefers-reduced-motion` ni con la pestaña oculta.
- Sin migraciones. Sin dependencias nuevas en producción.
- Hora en America/La_Paz, tomada del servidor.

## Review Focus

1. La imagen no carga o tarda: el reloj y el botón se leen y funcionan (tarea 3).
2. El clima no responde o responde basura: cielo despejado, sin demorar la página (tarea 8).
3. Nombre muy largo o de una sola palabra en iniciales, menú y tabla (tarea 2).
4. Pasante sin horario hoy, con dos tramos, o que se queda después de su hora: la barra no se pasa ni muestra atraso (tarea 4).
5. Equipo vacío o de 40 personas en la tabla del mes, en celular (tarea 5).

---

### Tarea 1: Fondos y elección por hora

**Files:** Create `scripts/fondos.mjs`, `public/fondos/*.webp`, `src/lib/scene.ts`, `tests/unit/scene.test.ts`.

**Interfaces — Produces:**
```ts
export const SCENES = ["amanecer", "dia", "tarde", "atardecer", "noche", "nublado", "lluvia", "lluvia-noche"] as const;
export type SceneId = (typeof SCENES)[number];
export type Weather = "clear" | "cloudy" | "rain";
export function sceneAt(hour: number, weather?: Weather): SceneId;
export type Scene = { sky: string; front: string; skySmall: string; frontSmall: string; tint: string; veil: number; gradient: [string, string] };
export const SCENE: Record<SceneId, Scene>;
```
`veil` es la opacidad del velo azul que va solo sobre el cielo, detrás del reloj: amanecer 0.34, dia 0.17, tarde 0.33, atardecer 0.12, nublado y lluvia 0.43, las noches 0. Todos los fondos comparten marco (1920 × 1423) y el Illimani cae en el mismo punto: x 0.51, y 0.346, ancho 0.34.

Las ocho imágenes ya están generadas, alineadas y recortadas en `.superpowers/aspecto/ia`; los originales, en `fondos-ia`, fuera de git.

- [ ] Prueba de `sceneAt`: 5.49 → noche, 5.5 → amanecer, 7.5 → dia, 15.5 → tarde, 17.75 → atardecer, 19 → noche, 0 → noche. Con `cloudy`: dia → nublado, noche → noche (de noche nublado se ve igual). Con `rain`: dia → lluvia, noche → lluvia-noche.
- [ ] Prueba de archivos: cada ruta de `SCENE` existe y cada par cumple su peso máximo.
- [ ] Ejecutar `npx vitest run tests/unit/scene.test.ts`. Esperado: falla porque no existe el módulo.
- [ ] `scripts/fondos.mjs <carpeta>`: une en un solo script, legible, los pasos ya probados de `.superpowers/aspecto/ia` (alinear con la foto base, seguir el borde, separar en capas). Escribe 1920 px para computadora y 900 px, recortado al Illimani, para celular. Rechaza una imagen cuya silueta se aparte más de 4 px en promedio y dice cuál fue.
- [ ] Ejecutar la prueba. Esperado: pasa. Commit `feat: fondos del Illimani según la hora`.

### Tarea 2: Identidad y navegación

**Files:** Modify `src/app/layout.tsx`, `src/app/globals.css`, `src/components/app-shell.tsx`, `src/components/nav-link.tsx`, `src/components/ui/button.tsx`. Create `src/components/avatar.tsx`, `src/lib/person.ts`, `tests/unit/person.test.ts`. Test `tests/e2e/roles.spec.ts`.

**Interfaces — Produces:** `initialsOf(name: string): string`; `hueOf(id: string): number` (0 a 5); `<Avatar id name size? />`, oculto a lectores de pantalla; `<AppShell user title children hero? />`, donde `hero` reemplaza la franja.

- [ ] Prueba de `initialsOf`: «Ana Quispe Mamani» → AQ, «Ana» → A, «  » → ?, «Ángel Ñuflo» → ÁÑ. `hueOf` da siempre lo mismo para el mismo id.
- [ ] Prueba de navegador por rol a 375 y 1280 px: los destinos de siempre, **Contraseña** y **Cerrar sesión** se alcanzan con el teclado y se ven completos. En celular, administrador tiene Inicio, Calendario, Informes, Cuentas y **Más**; **Más** se cierra con Escape y devuelve el foco. Un nombre de 60 letras no desborda.
- [ ] Ver que fallan. Implementar: Archivo con `next/font` y eje `wdth`, menú lateral desde `lg`, barra inferior debajo, amarillo `#ffc857` solo para la acción principal.
- [ ] La barra inferior respeta `env(safe-area-inset-bottom)` y no tapa el final de la página.
- [ ] Pasan esas pruebas y `npm run test:unit`. Commit `feat: letra, menú e iniciales`.

### Tarea 3: Illimani con parallax

**Files:** Create `src/components/mountain.tsx`, `tests/e2e/mountain.spec.ts`. Modify `src/components/app-shell.tsx`, `src/app/ingresar/page.tsx`, `src/app/que-se-guarda/page.tsx`. Delete `src/components/sky.tsx`, `src/lib/sky.ts`, `tests/unit/sky.test.ts`.

**Interfaces — Consumes:** `sceneAt`, `SCENE`. **Produces:** `<Mountain hour={number} weather={Weather} strip?>{behind}</Mountain>`; `behind` va entre el cielo y la montaña. Decorativo, salvo ese contenido.

- [ ] Prueba: a las 8 y a las 20 se pide el fondo correcto y ninguno más. Al bajar, las capas se mueven distinto; con movimiento reducido, no se mueven.
- [ ] Prueba: con las imágenes bloqueadas, se ve el degradado, el ingreso funciona y no hay error en la consola.
- [ ] Prueba de contraste: captura cada uno de los fondos sin el texto, a 360 y 1440 px, y mide el peor píxel detrás de cada texto. Mínimo 4,5:1; números grandes, 3:1.
- [ ] Ver que fallan. Implementar con `picture`, para que el celular baje solo su tamaño, y un solo `requestAnimationFrame`, activo solo mientras hay movimiento.
- [ ] Al cambiar de momento con la página abierta, fundido de un segundo cuando la imagen nueva ya cargó.
- [ ] Pasan esas pruebas, `login.spec.ts` y `notice.spec.ts`. Commit `feat: Illimani con parallax`.

### Tarea 4: Inicio del pasante

**Files:** Modify `src/app/inicio/{page,mark-panel,intern-board,home-state}.tsx|ts`, `src/components/{month-calendar,charts}.tsx`. Create `src/lib/shift-progress.ts`, `tests/unit/shift-progress.test.ts`. Test `tests/e2e/{home,mark,calendar}.spec.ts`.

**Interfaces — Produces:** `HomeState.schedule: { startTime: string; endTime: string }[]` (tramos de hoy, vacío si es feriado o no le toca);
`shiftProgress(schedule, minutes: number): { percent: number; label: string } | null`.

- [ ] Prueba de `shiftProgress`: sin horario → null; 08:00–12:00 con 220 min → 92 y «3 h 40 min de 4 h»; dos tramos de 4 h con 240 → 50; 300 de 240 → 100 y «5 h de 4 h». Ningún texto dice atraso ni falta.
- [ ] Prueba de navegador: «Llegué» completo a 360 × 640; tras marcar, la barra y la confirmación aparecen solo con la respuesta del servidor; si falla, no aparecen.
- [ ] Prueba: cada semana del calendario muestra sus horas aceptadas; **Te falta** lista los días Por corregir y Sin llenar, y cada uno abre su día. Sin pendientes dice «Estás al día».
- [ ] Ver que fallan, implementar según la muestra y quitar las cuatro tarjetas de resumen y el anillo, que repiten lo mismo. Las horas del mes, en revisión y de toda la pasantía siguen visibles.
- [ ] Pasan. Commit `feat: inicio del pasante`.

### Tarea 5: Inicio del equipo

**Files:** Modify `src/server/team.ts`, `src/app/inicio/page.tsx`, `src/components/{team-board,alert-list,charts}.tsx`. Create `src/components/{month-matrix,today-line}.tsx`. Test `tests/integration/team.test.ts`, `tests/e2e/team.spec.ts`.

**Interfaces — Produces:** en `TeamPerson`, `week` pasa a `month: { date: string; state: CalendarState | null }[]` y se agrega `segments: Segment[]` de hoy.

- [ ] Prueba de integración: `month` va del día 1 al último del mes; `segments` trae solo marcas válidas de hoy; una persona sin permiso no recibe nada; nunca incluye notas.
- [ ] Prueba de navegador: las tres cifras (están ahora, por revisar, horas del mes) coinciden con los datos; la tabla se puede leer por filas con lector de pantalla y lleva a cada calendario.
- [ ] Prueba con 0 y con 40 pasantes a 375 px: sin desplazamiento de la página. En celular la tabla muestra la semana actual; el mes completo, desde `md`.
- [ ] Ver que fallan e implementar. **Hoy** va de 08 a 18 y se extiende si alguien marcó fuera. El administrador conserva las horas por área; el funcionario sigue sin ver horas.
- [ ] Pasan. Commit `feat: inicio del equipo`.

### Tarea 6: Las demás pantallas

**Files:** Modify las páginas de `mi-qr`, `verificar`, `revision`, `asistencia`, `calendario`, `equipo`, `informes`, `admin`, `cambiar-clave`, `que-se-guarda`, `sin-permiso`, `src/app/{error,not-found}.tsx` y `src/components/{review-panel,form,day-facts}.tsx`. Create `src/app/creditos/page.tsx`. Test `tests/e2e/smoke.spec.ts`.

- [ ] Prueba que recorre todas las rutas por rol, a 320, 768 y 1280 px, en claro y oscuro: un solo `h1`, sin desplazamiento lateral, sin errores en la consola.
- [ ] Prueba: el QR sigue leyéndose, sobre blanco y con su margen, también en modo oscuro. `/creditos` abre sin iniciar sesión y nombra autores, enlaces, licencia y el uso de IA.
- [ ] Ver que fallan e implementar según la tabla de pantallas del diseño, sin quitar opciones. Se cambian clases y orden visual, no las acciones del servidor.
- [ ] Pasa toda la suite de navegador. Commit `feat: aspecto nuevo en todas las pantallas`.

### Tarea 7: PDF y Excel

**Files:** Modify `src/server/export/{pdf,excel}.ts`. Test `tests/unit/export.test.ts`.

- [ ] Las pruebas actuales de columnas, textos y totales quedan igual y siguen pasando.
- [ ] Prueba nueva: el encabezado de Excel lleva fondo azul noche y letra blanca; el PDF usa el mismo azul y cabe en las mismas páginas que antes.
- [ ] Ver que falla, implementar, generar un mes lleno y mirarlo en blanco y negro. Commit `feat: planilla con la identidad nueva`.

### Tarea 8: Clima

**Files:** Create `src/server/weather.ts`, `src/components/rain.tsx`, `tests/unit/weather.test.ts`. Modify `src/components/mountain.tsx`, `src/app/{ingresar,inicio,creditos}/page.tsx`, `.env.example`.

**Interfaces — Produces:** `getWeather(): Promise<Weather>`, nunca lanza; `readWeather(body: unknown): Weather`.

- [ ] Prueba de `readWeather`: códigos WMO 0, 1 y 2 → clear; 3, 45 y 48 → cloudy; 51 a 99 → rain; cualquier otra cosa → clear.
- [ ] Prueba de `getWeather`: error, respuesta inválida o más de 800 ms → clear; con `WEATHER=off` no sale a la red; las pruebas de navegador usan `off`.
- [ ] Ver que fallan. Implementar con las coordenadas públicas del centro de La Paz (-16.5, -68.15) y caché de 30 minutos. Leer antes la guía de `fetch` y caché de Next y las condiciones de Open-Meteo.
- [ ] La lluvia es un solo lienzo con pocas gotas; se detiene con la pestaña oculta y no aparece con movimiento reducido. Las luces titilan solo de noche.
- [ ] Citar Open-Meteo en `/creditos`. Commit `feat: fondo según el clima`.

### Tarea 9: Cierre

- [ ] Actualizar `README.md` con las imágenes, sus licencias y cómo cambiar un fondo. Sin nombres de personas ni de la institución.
- [ ] `npm run lint && npm run typecheck && npm run test:unit`, integración, navegador y `docker build`. Esperado: todo pasa y la imagen de Docker sirve `/fondos/dia-cielo.webp`.
- [ ] Mirar capturas de cada pantalla en celular y computadora, claro y oscuro.
- [ ] Revisión independiente de toda la rama y una sola pasada de arreglos. No unir ni publicar.
