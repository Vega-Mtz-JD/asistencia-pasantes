# Asistencia de pasantes

Sistema web para registrar la asistencia de pasantes. Reemplaza las fotos por WhatsApp con marcas hechas a la hora del servidor, verificaciones de funcionarios y una revisión acumulada del supervisor.

![Pantalla de ingreso, con el Illimani de fondo](docs/capturas/ingreso.png)

**Estado:** etapa 3 de 5. Los pasantes marcan su llegada y su salida, los funcionarios los verifican con un QR y el supervisor cierra los días acumulados. Los informes, las alertas y la vista del observador llegan en la etapa 4.

## Cómo se marca

![Pantalla para marcar, con la hora grande y la llegada registrada](docs/capturas/marcar.png)

El pasante toca **Llegué** o **Me voy**. Ninguna ubicación, horario o feriado se lo impide.

| Se guarda | No se guarda |
|---|---|
| Hora del servidor | Hora del celular |
| Distancia a la oficina, redondeada a 10 m, y margen de error | Coordenadas del pasante |
| Si usó la red de la oficina, cuando está configurada | Nombre del WiFi |
| Un número al azar que identifica el navegador | Modelo o número del celular |

**Lo que no prueba:** el GPS falla bajo techo y puede falsificarse, y una cuenta se puede prestar. Son pistas; la confianza viene de sumarlas a la verificación de un funcionario y la revisión del supervisor.

En el celular se puede instalar desde el menú del navegador, con **Agregar a pantalla de inicio**.

## Cómo se verifica y se revisa

<img src="docs/capturas/mi-qr.png" width="260" alt="Código QR del pasante"> <img src="docs/capturas/revision.png" width="260" alt="Un supervisor escaneó a un pasante: lo verifica y ve sus días por revisar">

1. El pasante abre **Mi QR**. Cambia cada 30 segundos y vence a los 60, así que una captura reenviada no sirve.
2. Un funcionario lo escanea con la cámara normal de su celular y toca **Verificar**. Queda unido a la última marca de hoy.
3. Si quien escanea es su supervisor, ve además los días acumulados. También están en **Revisión**, sin escanear.

**Aceptar todo** cierra los días con llegada y salida. Lo demás se decide aparte, uno por uno o eligiendo varios:

| Estado | Qué significa | Qué sigue |
|---|---|---|
| Por revisar | Nadie lo decidió todavía | Aceptar u observar. Sin registro: no vino o justificado |
| Observado | El supervisor hizo una pregunta | El pasante responde o pide corregir las horas |
| Respondido | El pasante contestó | El supervisor acepta, o marca no vino o justificado |
| Aceptado | Cuenta en las horas | Solo el supervisor puede reabrirlo |
| No vino, Justificado | Cerrado, sin sumar horas | Solo el supervisor puede reabrirlo |

Una corrección propone cómo debió quedar el día completo. Si se acepta, las marcas originales se guardan anuladas y el día dice **Corregido**.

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
| Vitest y Playwright | Prueban las reglas y los recorridos en un navegador real |

## Decisiones

- **El permiso se comprueba en cada página y acción** (`src/server/guard.ts`), no solo al entrar.
- **El historial no se puede alterar:** un trigger de PostgreSQL rechaza cambios y borrados.
- **Las cuentas se desactivan, no se borran,** para conservar sus registros.
- **Marcar dos veces no duplica:** cada marca lleva un identificador creado en el celular. Si se corta el internet, reenviarla devuelve la misma.
- **El QR no se guarda en la base:** es un texto firmado (HMAC) con la hora. Alterarlo rompe la firma.
- **Nadie aprueba lo que no vio:** cada día tiene una versión. Si cambió mientras el supervisor lo miraba, no se cierra.
- **Un horario nuevo no cambia el pasado:** cada día guarda el horario que regía.
- **El cielo sigue la hora de La Paz,** y una prueba asegura que el texto se lea a cualquier hora.

## Pruebas

```bash
npm run test:unit           # reglas puras
npm run test:integration    # reglas con PostgreSQL
npm run build && npm run test:e2e   # navegador
```

Más detalle: [guía diaria](docs/guia-diaria.md), [diseño](docs/superpowers/specs/2026-12-31-asistencia-pasantes-design.md) y [publicación](docs/despliegue.md).
