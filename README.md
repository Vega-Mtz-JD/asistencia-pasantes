# Asistencia de pasantes

Sistema web para registrar la asistencia de pasantes. Reemplaza las fotos por WhatsApp con marcas hechas a la hora del servidor, verificaciones de funcionarios y una revisión acumulada del supervisor.

![Pantalla de ingreso, con el Illimani de fondo](docs/capturas/ingreso.png)

**Estado:** etapa 5 de 5, en preparación. Los pasantes marcan, los funcionarios los verifican con un QR, el supervisor cierra los días acumulados y cada responsable ve avisos e informes. Lo que sigue es el [piloto](docs/piloto/README.md) con pasantes reales.

## Cómo se marca

![Pantalla para marcar, con la hora grande y la llegada registrada](docs/capturas/marcar.png)

El pasante toca **Llegué** o **Me voy**. Ninguna ubicación, horario o feriado se lo impide.

| Se guarda | No se guarda |
|---|---|
| Hora del servidor | Hora del celular |
| Distancia a la oficina, redondeada a 10 m, y margen de error | Coordenadas del pasante |
| Si usó la red de la oficina, cuando está configurada | Nombre del WiFi |
| Un número al azar que identifica el navegador | Número del celular, contactos ni fotos |
| Al ingresar, la dirección de internet y lo que el navegador dice de sí mismo | Recorrido después de marcar |

**Lo que no prueba:** el GPS falla bajo techo y puede falsificarse, y una cuenta se puede prestar. Son pistas; la confianza viene de sumarlas a la verificación de un funcionario y la revisión del supervisor.

En el celular se puede instalar desde el menú del navegador, con **Agregar a pantalla de inicio**.

## Cómo se verifica y se revisa

<img src="docs/capturas/mi-qr.png" width="260" alt="Código QR del pasante"> <img src="docs/capturas/revision.png" width="260" alt="Un supervisor escaneó a un pasante: lo verifica y ve sus días por revisar">

1. El pasante abre **Mi QR**. Cambia cada 30 segundos y vence a los 60, así que una captura reenviada no sirve.
2. Un funcionario lo escanea con la cámara normal de su celular y toca **Verificar**. Queda unido a la última marca de hoy.
3. Si quien escanea es su supervisor, ve además los días acumulados. También están en **Revisión**, sin escanear.

**Aceptar todo** cierra los días con llegada y salida que coinciden con su horario, marcados ese mismo día. Lo demás se decide aparte, uno por uno o eligiendo varios:

| Estado | Qué significa | Qué sigue |
|---|---|---|
| Por revisar | Nadie lo decidió todavía | Aceptar o pedir corrección. Sin registro: no vino o justificado |
| Por corregir | El supervisor pidió cambiar o explicar algo | El pasante corrige el día o responde |
| Respondido | El pasante contestó | El supervisor acepta, o marca no vino o justificado |
| Aceptado | Cuenta en las horas | Solo el supervisor puede reabrirlo |
| No vino, Justificado | Cerrado, sin sumar horas | Solo el supervisor puede reabrirlo |

El pasante puede llenar días pasados o corregirlos desde que empezó su pasantía: pone sus horas y lo que hizo, y lo envía. El supervisor lo acepta en un paso o le pide corregirlo con un comentario, las veces que haga falta. Hasta entonces no suma y el pasante puede retirarlo. Al aceptar, las marcas originales se guardan anuladas y el día dice **Corregido** o **Llenado después**.

## Calendario

![Inicio del pasante: su mes en colores, el detalle de un día y sus gráficos](docs/capturas/calendario.png)

Cada día tiene el color de su estado: aceptado, en revisión, por corregir, sin llenar, feriado o sin asistencia. Al tocarlo se ven sus horas, lo que hizo y qué sigue. Cualquier persona puede dejar **notas personales** en un día: en el sistema solo las ve quien las escribió.

## Avisos e informes

![Inicio del administrador: el mes del equipo en colores, quién está hoy y qué conviene mirar](docs/capturas/inicio.png)

El inicio muestra quién está ahora, los días por revisar y las horas aceptadas. Debajo, el mes completo con una fila por pasante: cada cuadro es un día con el color de su estado, y el nombre abre su calendario. **Para mirar** reúne pistas de los días sin cerrar: sin registro, sin salida, lejos de la oficina, atrasos, un mismo celular usado por dos pasantes y días que esperan revisión hace más de una semana. Al revisar el día, el aviso se va.

![Informe de un mes, con descarga en PDF y Excel](docs/capturas/informes.png)

| Quién | Ve |
|---|---|
| Administrador | Equipo, avisos e informes de todos, y horas por área |
| Supervisor | Lo mismo, de sus asignados, y decide en **Revisión** |
| Observador | Equipo e informes de sus asignados, sin decidir |
| Funcionario | A quiénes verificó en los últimos 30 días |

Cómo se cuenta:

- **Sin registro no es una falta.** Solo es **No vino** si un supervisor cerró el día así.
- **Atraso:** la primera llegada pasa la hora de entrada más la tolerancia. Los minutos se cuentan desde la hora de entrada.
- **Diferencia:** horas hechas menos horas del horario, solo en días revisados. Un día justificado no debe horas.
- **La planilla cuenta jornadas, no horas exactas:** medio día son 4 horas y día completo, 8. El sistema sugiere la más cercana a lo trabajado; si es distinta a su horario, el supervisor la confirma o la cambia.
- Las horas aceptadas y las que faltan revisar van siempre separadas, y el día de hoy no entra.

El PDF de un pasante es una planilla de una hoja por mes, con el total al final y espacio para dos firmas. El Excel trae los mismos totales y una fila por día, con las horas exactas.

## Ejecutarlo

Necesitas Node.js 22 y Docker.

```bash
npm install
docker compose up -d --wait
cp .env.example .env.local        # completa BETTER_AUTH_SECRET
npm run db:migrate
npm run admin:create -- --name "Tu nombre" --email tu@correo.com
npm run dev
```

Abre http://localhost:3000 e ingresa con la contraseña temporal que mostró el penúltimo comando.

## Herramientas y por qué

| Herramienta | Por qué |
|---|---|
| Next.js y React | Pantallas y servidor en un solo proyecto |
| TypeScript | Detecta muchos errores antes de publicar |
| PostgreSQL y Drizzle | La base misma rechaza datos imposibles; las consultas se revisan al compilar |
| Better Auth | Sesiones y contraseñas sin inventar la seguridad |
| Tailwind CSS y shadcn/ui | Diseño parejo en celular y PC |
| Motion | La confirmación al marcar, sin hacer esperar |
| qr | Dibuja el código QR, sin dependencias |
| pdfmake | PDF con tablas largas: 2000 filas en cerca de un segundo |
| write-excel-file | Excel con fechas y horas que se pueden sumar |
| Vitest y Playwright | Prueban las reglas y los recorridos en un navegador real |

## Decisiones

- **El permiso se comprueba en cada página y acción** (`src/server/guard.ts`), no solo al entrar.
- **El historial no se puede alterar:** un trigger de PostgreSQL rechaza cambios y borrados.
- **Las cuentas se desactivan, no se borran,** para conservar sus registros.
- **Marcar dos veces no duplica:** cada marca lleva un identificador creado en el celular. Si se corta el internet, reenviarla devuelve la misma.
- **El QR no se guarda en la base:** es un texto firmado (HMAC) con la hora. Alterarlo rompe la firma.
- **Nadie aprueba lo que no vio:** cada día tiene una versión. Si cambió mientras el supervisor lo miraba, no se cierra.
- **Un horario nuevo no cambia el pasado:** cada día guarda el horario que regía.
- **Un solo cálculo para todo:** la pantalla, el PDF y el Excel usan la misma función (`src/lib/report.ts`), así que no pueden dar números distintos.
- **Los avisos no se guardan:** se calculan al abrir, y no hace falta un botón para descartarlos.
- **Los archivos no quedan en el servidor:** se generan al pedirlos.
- **El fondo sigue la hora y el clima de La Paz.** Una prueba asegura que el texto se lea sobre los ocho fondos. Si el clima no responde, se ve despejado, sin espera.
- **El movimiento es opcional:** se detiene si el dispositivo pide menos movimiento.

## Fondos

Las ocho vistas del Illimani están en `public/fondos/`, cada una en dos capas: el cielo y la montaña, para que la hora pase por detrás de la cumbre. La hora a la que cambia cada una está en `src/lib/scene.ts`.

Para cambiar un fondo, pon en una carpeta las ocho imágenes, con el mismo encuadre y los nombres que usa el script. Si una no calza con las demás, el script avisa y se ajusta en su tabla `FIT`.

```bash
node scripts/fondos.mjs carpeta-con-las-imagenes
```

El clima viene de [Open-Meteo](https://open-meteo.com/), gratis para uso no comercial. Solo se le pregunta por la ciudad, sin datos de nadie. Se apaga con `WEATHER=off`.

**Licencias:** los fondos derivan de [La Paz Skyline](https://commons.wikimedia.org/wiki/File:La_Paz_Skyline.jpg), de EEJCC, con licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es). La luz y el clima se cambiaron con inteligencia artificial, y los archivos de `public/fondos/` conservan esa licencia. Los datos del clima son [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es). La aplicación lo muestra en **Créditos de las fotos**.

## Pruebas

```bash
npm run test:unit           # reglas puras
npm run test:integration    # reglas con PostgreSQL
npm run build && npm run test:e2e   # navegador
```

Más detalle: [guía diaria](docs/guia-diaria.md), [diseño](docs/superpowers/specs/2026-12-31-asistencia-pasantes-design.md) y [publicación](docs/despliegue.md).
