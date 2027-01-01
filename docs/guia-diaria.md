# Guía diaria: encender, apagar y continuar

Todos los comandos se escriben en una terminal, dentro de la carpeta del proyecto:

```bash
cd ~/Proyectos/Proyecto_asistencias*
```

## Encender

**1. Docker.** En esta laptop no arranca solo, así que hace falta cada vez que la enciendes:

```bash
sudo systemctl start docker
```

**2. La base de datos:**

```bash
docker compose up -d --wait
```

**3. El sistema.** Esta terminal queda ocupada mientras lo usas; no la cierres:

```bash
npm run dev
```

**4.** Abre http://localhost:3000 e ingresa con tu cuenta.

## Apagar

**1.** En la terminal donde corre `npm run dev`, presiona `Ctrl + C`.

**2.** Detén la base de datos. Los datos se conservan:

```bash
docker compose stop
```

**3.** Apaga la laptop normalmente, desde el menú o con:

```bash
systemctl poweroff
```

Si olvidas los pasos 1 y 2 y apagas desde el menú, no pasa nada: el sistema cierra todo en orden. Lo que sí conviene evitar es cortar la energía o mantener presionado el botón de encendido.

## Lo que nunca debes escribir

| Comando | Qué pasaría |
|---|---|
| `docker compose down -v` | Borra la base de datos: cuentas, horarios y marcas |
| `docker volume rm` o `docker volume prune -a` | Puede borrar esta base y las de tus otros proyectos |
| `git reset --hard` o `git clean -fd` | Borra cambios que no guardaste en Git |

Tampoco borres `.env.local`: tiene la configuración de tu laptop y no está en Git.

## Probar la página

1. Como **administrador**, abre **Oficina** y guarda las coordenadas del edificio.
2. En **Cuentas**, abre la cuenta de un pasante y completa su área y su horario.
3. En una ventana de incógnito, ingresa como ese **pasante** y toca **Llegué**.
4. Espera un minuto, toca **Me voy** y escribe qué hiciste.
5. Abre **Mi asistencia** para ver el día y las horas.

Para probar la verificación y la revisión necesitas varias cuentas abiertas a la vez. Usa navegadores distintos, o una ventana normal y una de incógnito:

1. Como **administrador**, crea un funcionario y un supervisor, y en la cuenta del supervisor asígnale el pasante.
2. Como **pasante**, marca tu llegada y abre **Mi QR**.
3. Como **supervisor**, abre **Revisión**. Solo muestra días que ya terminaron, así que el día de hoy aparece mañana.
4. Como **pasante**, toca un día pasado en el calendario del inicio y elige **Llenar este día**. Se puede desde el inicio de su pasantía.
5. Como **supervisor**, vuelve a **Revisión**: acéptalo, o toca **Pedir corrección** y escribe qué debe cambiar.

La cámara no puede abrir el QR de tu laptop: su dirección dice `localhost`, que en el celular es el propio celular.

Desde un celular prueba la página publicada: https://asistencia-pasantes.vercel.app. Tiene su propia base, distinta de la de tu laptop.

**Al incorporar a un pasante de verdad:** las faltas se cuentan desde que completas su área y su horario. Si le entregas la contraseña días después, pon en **Inicio de la pasantía** su primer día real.

### Sacar un informe

1. Como administrador, supervisor u observador, abre **Informes**.
2. Elige las fechas o toca el nombre de un mes. Puedes filtrar por área o por pasante.
3. Toca **Descargar PDF** o **Descargar Excel**. Para la planilla con sus días y el espacio para firmar, abre primero a la persona.

El informe llega hasta ayer. **Cómo se cuenta**, al final de la página, explica cada columna.

## Continuar programando

Mira en qué rama estás y si hay cambios sin guardar:

```bash
git status
```

El código se actualiza solo en el navegador mientras `npm run dev` está corriendo. Si trajiste cambios de otra computadora, antes de encender el sistema:

```bash
npm install
```

```bash
npm run db:migrate
```

Para correr las pruebas, con la base encendida. Usan bases aparte y no tocan tus datos:

```bash
npm run test:unit
```

```bash
npm run test:integration
```

```bash
npm run build && npm run test:e2e
```

Para seguir con Claude, abre esta misma sesión en la aplicación y escribe qué quieres hacer, por ejemplo: *"Preparemos el piloto"*.

### En qué quedamos (1 de enero de 2027)

- **Etapa 1**, cuentas, áreas y horarios: terminada, en la rama `main`.
- **Etapa 2**, marcar e historial: terminada, en la rama `main`.
- **Etapa 3**, QR, verificación, revisión del supervisor y correcciones: terminada, en la rama `main`.
- **Etapa 4**, informes, avisos y observador: terminada, en la rama `main` y publicada.
- **Planilla por jornadas:** medio día o día completo, confirmados por el supervisor. En la rama `main` y publicada.
- **Etapa 6**, calendario, días pasados, notas y paneles: en la rama `etapa-6-calendario`, sin publicar.
- **GitHub:** el código está en https://github.com/Vega-Mtz-JD/asistencia-pasantes y es público.
- **Publicación:** https://asistencia-pasantes.vercel.app, con la base en Neon. Muestra lo que está en la rama `main` de GitHub.

## Copia de seguridad

El código está en GitHub, pero solo hasta lo último que subiste. Para subir lo nuevo, después de guardarlo en Git:

```bash
git push
```

El repositorio es público: nunca subas `.env.local`, copias de la base ni datos de personas reales. Los datos de la laptop están solo aquí; los de la página publicada, en Neon.

Para copiar los datos de la página publicada, cifrados, usa `npm run copia`. Los pasos están en [despliegue.md](despliegue.md#copias-de-seguridad).

## Si algo falla

| Lo que ves | Qué hacer |
|---|---|
| `Cannot connect to the Docker daemon` | Falta el paso 1: `sudo systemctl start docker` |
| `ECONNREFUSED 127.0.0.1:5433` o la página da error al ingresar | La base está apagada: `docker compose up -d --wait` |
| `Port 3000 is in use` | El sistema ya está corriendo en otra terminal. Usa esa o ciérrala con `Ctrl + C` |
| `relation ... does not exist` | Faltan tablas: `npm run db:migrate` |
| Olvidaste la contraseña del único administrador | Crea otro: `npm run admin:create -- --name "Tu nombre" --email otro@ejemplo.test` |
