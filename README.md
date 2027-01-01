# Asistencia de pasantes

Sistema web para registrar la asistencia de pasantes. Reemplaza las fotos por WhatsApp con marcas hechas a la hora del servidor, verificaciones de funcionarios y una revisión acumulada del supervisor.

![Pantalla de ingreso, con el Illimani de fondo](docs/capturas/ingreso.png)

**Estado:** etapa 2 de 5. Los pasantes ya marcan su llegada y su salida y ven sus horas por mes. El administrador maneja cuentas, áreas, horarios, feriados, asignaciones y la ubicación de la oficina. La verificación con QR y la revisión del supervisor llegan en la etapa 3.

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
| Vitest y Playwright | Prueban las reglas y los recorridos en un navegador real |

## Decisiones

- **El permiso se comprueba en cada página y acción** (`src/server/guard.ts`), no solo al entrar.
- **El historial no se puede alterar:** un trigger de PostgreSQL rechaza cambios y borrados.
- **Las cuentas se desactivan, no se borran,** para conservar sus registros.
- **Marcar dos veces no duplica:** cada marca lleva un identificador creado en el celular. Si se corta el internet, reenviarla devuelve la misma.
- **El cielo sigue la hora de La Paz,** y una prueba asegura que el texto se lea a cualquier hora.

## Pruebas

```bash
npm run test:unit           # reglas puras
npm run test:integration    # reglas con PostgreSQL
npm run build && npm run test:e2e   # navegador
```

Más detalle: [guía diaria](docs/guia-diaria.md), [diseño](docs/superpowers/specs/2026-12-31-asistencia-pasantes-design.md) y [publicación](docs/despliegue.md).
