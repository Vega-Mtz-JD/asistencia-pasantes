# Publicar el sistema

## Variables

| Variable | Qué es |
|---|---|
| `DATABASE_URL` | Conexión de Neon que dice `-pooler` |
| `DATABASE_URL_DIRECT` | Conexión de Neon sin `-pooler`, para las migraciones |
| `BETTER_AUTH_SECRET` | Texto secreto. Genera uno con `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | Dirección pública, por ejemplo `https://mi-proyecto.vercel.app` |

Cambiar `BETTER_AUTH_SECRET` cierra todas las sesiones e invalida los QR y escaneos abiertos. No borra datos.

Escríbelas solo en el panel del servicio. Nunca en el código ni en un chat.

## Neon y Vercel

1. En Neon crea un proyecto con PostgreSQL 17 y copia sus dos conexiones.
2. En Vercel importa el repositorio de GitHub y carga las cuatro variables en **Production**.
3. Publica. Las migraciones corren solas antes de compilar.
4. Si Vercel te da otra dirección, corrige `BETTER_AUTH_URL` y vuelve a publicar.
5. Comprueba que `/api/salud` responda `{"ok":true}`.

El plan gratuito de Vercel es para uso personal no comercial. Antes del piloto con la institución hay que consultarle a Vercel.

**Revisa que `DATABASE_URL`, `DATABASE_URL_DIRECT` y `BETTER_AUTH_URL` valgan solo para Production** antes de subir cualquier otra rama. Vercel propone *Production and Preview*, y así una versión de prueba usaría los datos reales.

Para las vistas previas (**Preview**) carga solo un `BETTER_AUTH_SECRET` distinto: sin él fallan. No tienen base de datos, así que no permiten ingresar. Si alguna vez la necesitan, dales una aparte: nunca la real.

Si cambias de servidor, el proxy que tenga delante debe **reemplazar** la cabecera `X-Forwarded-For`. Si solo reenvía la que manda el visitante, cualquiera puede saltarse el límite de intentos.

## Primer administrador

Desde tu computadora, en una terminal que no guarde el historial, con la conexión de producción:

```bash
DATABASE_URL="conexión directa de Neon" npm run admin:create -- --name "Nombre" --email correo@ejemplo.com
```

Muestra la contraseña temporal una sola vez.

## Ubicación de la oficina

1. La dirección pública debe empezar con `https://`. Sin eso se puede marcar, pero los celulares no dan la ubicación. En tu computadora, `http://localhost` también sirve.
2. Ingresa como administrador y abre **Oficina**.
3. Copia las coordenadas del edificio desde un mapa y empieza con un radio de 100 metros.
4. Prueba marcar en cada piso, con WiFi y con datos móviles. Si salen muchas ubicaciones imprecisas, ajusta el radio.

Agregar la red de la oficina es opcional. Solo se reconoce si el servidor recibe **una** dirección en `X-Forwarded-For`; con varios proxies queda sin comprobar.

## Probar el QR

1. `BETTER_AUTH_URL` debe ser la dirección pública: es la que va dentro del QR.
2. Cada funcionario ingresa una vez en el navegador que abre la cámara. En iPhone, la aplicación instalada y el navegador guardan sesiones separadas.
3. Escanea con un Android y un iPhone, con brillo bajo y desde unos dos metros.

## Copias de seguridad

El plan gratuito de Neon solo deja volver atrás unas horas, así que la copia propia es indispensable. Haz una cada semana; durante el piloto, una cada día.

Necesitas Docker encendido y `gpg`, que Debian y Ubuntu ya traen. En tu computadora, dentro del proyecto:

```bash
npm run copia
```

Pide la conexión **directa** de Neon (sin `-pooler`) y una contraseña para cifrar. No muestra lo que escribes ni lo guarda en el historial. La copia queda en `copias-asistencia`, en tu carpeta personal; para usar otra, `npm run copia -- --carpeta /ruta`.

Comprueba que sirve, con el nombre que te mostró:

```bash
npm run copia:probar -- ~/copias-asistencia/asistencia-2027-01-15-173005.dump.gpg
```

La restaura en una base temporal que se borra sola y dice cuántos pasantes, días y marcas tiene. No toca la base publicada ni la de tu computadora. Una copia que nunca se probó no cuenta.

- Lleva la copia al lugar que acuerden con la institución, y la contraseña a otro distinto. **Sin la contraseña no se puede abrir.**
- Nunca la subas a GitHub ni la mandes por WhatsApp: tiene datos personales.
- No incluye las sesiones abiertas: después de restaurar, cada persona vuelve a ingresar.

Para recuperar el sistema, crea en Neon una base nueva y **vacía**, y restaura ahí:

```bash
npm run copia:restaurar -- ~/copias-asistencia/asistencia-2027-01-15-173005.dump.gpg
```

Pide la conexión directa y la contraseña sin mostrarlas, y se niega si la base ya tiene tablas. Después cambia las variables en Vercel por las de la base nueva y vuelve a publicar.

## Alternativa: Render

1. Crea un Web Service desde el repositorio. Render detecta el `Dockerfile`.
2. Carga las variables y usa `/api/salud` como ruta de salud.
3. Aplica las migraciones desde tu computadora antes de publicar: `DATABASE_URL_DIRECT="…" npm run db:migrate`.

El plan gratuito se duerme tras 15 minutos sin uso y tarda cerca de un minuto en despertar. Revisa también que el límite de intentos distinga a cada persona: si el registro dice *could not determine a client IP*, hay que configurar `advanced.ipAddress` en `src/server/auth.ts` con los datos de su proxy.
