# Asistencia de pasantes

Sistema web para registrar la asistencia de pasantes. Reemplaza las fotos por WhatsApp con marcas hechas a la hora del servidor, verificaciones de funcionarios y una revisión acumulada del supervisor.

![Pantalla de ingreso, con el Illimani de fondo](docs/capturas/ingreso.png)

**Estado:** etapa 1 de 5. Ya funcionan el ingreso, los roles, las cuentas, las áreas, los horarios, los feriados y las asignaciones. Marcar asistencia llega en la etapa 2.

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
| Vitest y Playwright | Prueban las reglas y los recorridos en un navegador real |

## Decisiones

- **El permiso se comprueba en cada página y acción** (`src/server/guard.ts`), no solo al entrar.
- **El historial no se puede alterar:** un trigger de PostgreSQL rechaza cambios y borrados.
- **Las cuentas se desactivan, no se borran,** para conservar sus registros.
- **El cielo sigue la hora de La Paz,** y una prueba asegura que el texto se lea a cualquier hora.

## Pruebas

```bash
npm run test:unit           # reglas puras
npm run test:integration    # reglas con PostgreSQL
npm run build && npm run test:e2e   # navegador
```

Más detalle: [diseño](docs/superpowers/specs/2026-12-31-asistencia-pasantes-design.md) y [publicación](docs/despliegue.md).
