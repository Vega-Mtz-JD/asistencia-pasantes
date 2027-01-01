# Sistema de asistencia de pasantes

Estado: **aprobado el 2026-12-31**. Lo marcado con (P) es una propuesta nuestra que nadie pidió expresamente: corregir si no cuadra.

Desde la etapa 6, [el diseño del calendario y los paneles](2027-01-01-calendario-y-paneles-design.md) reemplaza lo que aquí se dice de observar, corregir y los paneles.

## 1. Para qué

Hoy los pasantes mandan una foto por WhatsApp con un funcionario al llegar y al salir. Consultar días u horas después es difícil. Una planilla en papel tampoco permite comprobar las horas.

El sistema debe permitir que el supervisor **confíe en los registros sin tener que vigilar**, y que cada pasante consulte sus días y horas.

**Metas**
- Marcar llegada o salida en pocos toques.
- Que un funcionario confirme a un pasante en segundos, sin instalar nada.
- Que el supervisor revise días o semanas acumuladas de una sola vez.
- Alertas, vistas e informes.
- Costo cero durante el piloto.
- Aspecto formal, digno de una institución, y calidad suficiente para el portafolio del equipo.

**Fuera de la primera versión:** funcionarios (ya tienen biométrico), app de tienda, fotos, reconocimiento facial, sanciones, notificaciones por correo o WhatsApp.

**Sería un fracaso si** resulta molesto, si trata cada atraso como una falta grave, o si aparenta una certeza que no tiene.

## 2. Roles

| Rol | Puede |
|---|---|
| Administrador | Crear cuentas, áreas, horarios, ubicación de la oficina y asignaciones; ver todo |
| Supervisor | Revisar, aceptar u observar a sus pasantes asignados; resolver correcciones; informes; verificación rápida |
| Funcionario | Solo verificación rápida: confirma que vio al pasante en ese momento |
| Observador | Solo mirar a los pasantes o áreas asignados, y sus informes |
| Pasante | Marcar, mostrar su QR, responder observaciones, pedir correcciones, ver lo suyo |

- Las cuentas las crea el administrador; no hay registro público. (P)
- Un pasante puede tener varios supervisores; basta con que revise uno. (P)
- Funcionario y Observador están separados porque confirmar y mirar son permisos distintos. (P)

## 3. Cómo funciona

### Marcar
1. El pasante toca **Llegué** o **Me voy**. El botón cambia según su última marca.
2. El navegador pide la ubicación y espera unos 8 segundos como máximo.
3. La marca se guarda con la **hora del servidor**. Nunca se acepta la hora del celular.
4. La ubicación da uno de estos resultados: *en oficina*, *lejos*, *imprecisa* o *sin ubicación*. **Ninguno impide marcar.**
5. Al salir puede escribir qué hizo (opcional). (P)

- Se permiten varios tramos por día, por ejemplo mañana y tarde. (P)
- Dos toques seguidos no crean dos marcas.
- Se guarda la distancia aproximada y la precisión, no las coordenadas. Solo se pide ubicación al marcar. (P)
- Opcional: si el administrador registra la dirección de internet de la oficina, la marca también dice *red de oficina*. Una web no puede leer el nombre del WiFi.
- Sin internet no se puede marcar: se usa una corrección.

### QR del pasante
- Cambia cada 30 segundos y vence a los 60, para que una captura reenviada no sirva después. (P)
- Se escanea con la cámara normal del celular, que abre la página del sistema.
- Si quien escanea no tiene sesión, entra y continúa: el escaneo válido se conserva 10 minutos en su navegador. La sesión queda recordada. (P)
- Lo que se abre depende del rol:
  - **Funcionario:** nombre del pasante, última marca del día y botón **Verificar**.
  - **Supervisor asignado:** revisión acumulada, con el botón Verificar arriba.
  - **Otros:** mensaje de que no tiene permiso.
- La verificación guarda quién y a qué hora, y se une a la última marca de ese día. Si el pasante aún no marcó, se le pide marcar primero.
- Nadie puede verificarse a sí mismo.

### Revisión acumulada
Solo del supervisor asignado. Se abre con el QR o desde su panel.

```
Juan Pérez · pendiente: lun 5 a vie 9
Lun  08:02-12:05  en oficina      verificó: Ana
Mar  08:41-12:00  sin ubicación
Mié  sin registro
[Aceptar todo]   [Observar días]
```

- Muestra todos los días laborables sin cerrar, incluidos los que no tienen registro. El día en curso no entra.
- **Aceptar todo** acepta los días con entrada y salida. Los días *sin registro* o *sin salida* se muestran aparte y se deciden uno por uno, para no convertir una falta en asistencia por accidente. (P)
- Un día sin registro puede cerrarse como *no vino* o *justificado*. No suma horas.
- Al observar se elige un motivo (*llegó tarde*, *no vino*, *se fue antes*, *otro*) y un comentario opcional.

### Estados de un día

`pendiente → aceptado`
`pendiente → observado → respondido → aceptado | no vino | justificado`

- El pasante responde *es correcto* o explica. El supervisor cierra siempre, incluso sin respuesta.
- **Verificado hasta** es el último día laborable antes del primer día sin cerrar.
- Un supervisor puede reabrir un día cerrado, con motivo. (P)

### Correcciones
El pasante pide corregir una hora o agregar una marca olvidada, con motivo. El supervisor acepta o rechaza. La marca original se conserva y el día muestra que fue corregido.

### Horarios y alertas
- El horario se define por pasante: días, hora de entrada y salida, y tolerancia (15 minutos por defecto). Hay una lista de feriados. (P)
- Las alertas son avisos dentro del sistema, en tono neutro: atraso, falta, salida sin marcar, ubicación lejana, varios pasantes marcando desde un mismo celular, y revisión pendiente hace más de 7 días.
- Se calculan al abrir el panel, así no dependen de tareas programadas.

### Informes
Por pasante, área y rango de fechas: días asistidos, faltas, atrasos, horas totales, horas de más o de menos, y estado de revisión. Descarga en PDF y Excel. Las horas sin aceptar se muestran separadas de las aceptadas.

## 4. Límites conocidos

El GPS falla bajo techo, no distingue pisos y puede falsificarse. Un pasante puede prestar su cuenta. El sistema **deja pistas y responsables, no pruebas absolutas**: su fuerza está en sumar hora del servidor, ubicación, verificación de alguien y revisión del supervisor.

## 5. Enfoques considerados

| Enfoque | Resultado |
|---|---|
| **Web instalable** | **Elegido.** Un solo sistema para todo celular y PC; el funcionario no instala nada |
| App Android + panel web | Descartado: lee el WiFi, pero deja fuera a los iPhone y casi duplica el trabajo |
| Web solo con QR | Descartado: los días sin escaneo dependen de la memoria |

**Tecnología:** se eligió Next.js sobre Laravel. Laravel era la vía más segura porque el equipo ya lo conoce, pero aprender tecnología actual es un objetivo del proyecto y el aspecto visual pesa mucho. A cambio, habrá una curva de aprendizaje.

## 6. Tecnología

| Parte | Elección | Por qué |
|---|---|---|
| Aplicación | Next.js (React) + TypeScript | Pantallas y servidor en un solo proyecto y lenguaje |
| Diseño | Tailwind CSS + shadcn/ui | Componentes propios y editables, aspecto parejo |
| Animación | Motion | Transiciones y efectos en React |
| Base de datos | PostgreSQL + Drizzle | Relaciones claras; consultas revisadas por TypeScript |
| Sesiones | Better Auth | No programar la seguridad desde cero |
| Pruebas | Vitest + Playwright | Cálculos y flujos completos |
| Desarrollo | Node.js + PostgreSQL en Docker | Instalación corta |
| Código | GitHub, repositorio privado | |
| Publicación | Vercel (desarrollo y demostración) + Neon | Gratis, HTTPS incluido |

**Condición de Vercel:** su plan gratuito es solo para uso personal no comercial. Antes del piloto con la institución hay que consultar si este uso entra. Si no, se publica en Render gratuito con Docker, que se duerme tras 15 minutos sin uso y tarda cerca de un minuto en despertar. Por eso el proyecto tendrá Dockerfile desde la etapa 1 y no dependerá de servicios exclusivos de Vercel.

No se guardan archivos en el servidor; los informes se generan al momento. El mismo Docker permite mudarse a un servidor de la institución.

### Aspecto visual

Objetivo: que impresione al verlo, se sienta actual y mantenga una imagen formal e institucional.

**Estilo elegido: A, "Cielo paceño".** Maqueta de referencia: `docs/diseno/estilo-a.html`.

- Cielo con el Illimani de fondo, que cambia según la hora de La Paz: amanecer, día, atardecer y noche.
- Letra Figtree, reloj grande y fino, paneles azul noche, acción principal en blanco.
- La barra para mover la hora es solo de la maqueta; no va en el sistema.
- El texto debe leerse bien a cualquier hora del cielo: se comprueba el contraste en las cuatro fases.
- En tablas, informes y administración el cielo queda reducido a una franja superior, con fondo liso para trabajar. (P)

- Los efectos fuertes van en el ingreso, la confirmación al marcar y el panel principal. Las tablas y la revisión quedan sobrias y legibles.
- Marcar debe seguir siendo inmediato: ninguna animación hace esperar al usuario.
- Fluido en celulares modestos; respeta la opción de reducir movimiento; las pantallas de trabajo tienen modo claro y oscuro.

La primera versión **se ve** moderna, pero no incluye funciones de IA. Un resumen o consulta en lenguaje natural podría evaluarse después del piloto.

### Portafolio

- Una demostración pública separada, con base de datos propia y **solo datos inventados**, con una cuenta de ejemplo por rol. (P)
- README con capturas, problema, decisiones y cómo ejecutarlo.
- El nombre o logotipo de la institución se usa públicamente solo con su permiso; si no, la demostración lleva un nombre genérico.

## 7. Datos

- `users`: nombre, correo, clave, rol, activo
- `areas`: nombre, piso
- `interns`: usuario, área, carrera, fechas de inicio y fin
- `assignments`: supervisor u observador ↔ pasante o área
- `schedules` y `holidays`
- `workdays`: pasante, fecha, estado, descripción. Único por pasante y fecha
- `marks`: día, tipo, hora, resultado de ubicación, distancia, precisión, red, dispositivo, anulada por corrección
- `verifications`: marca, quién, hora
- `reviews`: día, supervisor, decisión, motivo, comentario, respuesta
- `corrections`: día, marca, hora pedida, motivo, decisión
- `audit_logs`: quién, qué, antes, después, cuándo. Solo se agrega

Las horas se guardan en UTC y se muestran en `America/La_Paz`. Las cuentas se desactivan, no se borran.

## 8. Seguridad y fallas

- Todo permiso se comprueba en el servidor, con pruebas por rol.
- Límite de intentos al iniciar sesión; clave inicial de cambio obligatorio.
- QR firmado por el servidor y con vencimiento.
- Mensajes claros si falla la ubicación, vence el QR o se corta el internet.
- Copia de la base cada semana, guardada en un lugar privado acordado con la institución, y una restauración probada antes del piloto.
- **Antes de usar datos reales:** visto bueno de la institución y aviso a los pasantes sobre qué se guarda y quién lo ve.

## 9. Pruebas

Automáticas: cálculo de horas y tramos, doble toque, permisos por rol, vencimiento del QR, aceptar todo con días incompletos, estados y correcciones. Manuales: Android y iPhone reales, dentro de la oficina, en ambos pisos y con datos móviles.

## 10. Orden de construcción

1. **Base:** Docker, cuentas, roles, áreas, horarios y primera publicación.
2. **Marcar:** llegada, salida, ubicación e historial del pasante.
3. **Verificar y revisar:** QR, verificación rápida, revisión acumulada, observaciones y correcciones.
4. **Informes y alertas:** paneles, PDF, Excel y observador.
5. **Piloto:** pocos pasantes durante dos semanas, en paralelo con WhatsApp.

Publicar desde la etapa 1 evita descubrir los problemas de despliegue al final.

## 11. Queda a criterio de quien construya

Librerías de PDF, Excel y QR, distribución exacta de las pantallas, textos e índices de la base.
