# Etapa 5: piloto

> **Para quien lo ejecute:** usar superpowers:executing-plans, tarea por tarea. Los pasos llevan casillas para seguir el avance.

**Objetivo:** usar el sistema dos semanas con pocos pasantes reales, a la par de WhatsApp, y decidir con datos si lo reemplaza.

**Enfoque:** primero se programa solo lo que hace falta para usar datos reales con cuidado (Parte A). Después viene el piloto, que hacen personas (Parte B). No se agregan funciones nuevas mientras dura.

**Tecnología:** la misma. Sin dependencias nuevas.

**Diseño:** `docs/superpowers/specs/2026-12-31-asistencia-pasantes-design.md` (secciones 6, 8, 9 y 10) y `docs/superpowers/specs/2027-01-01-planilla-jornadas-design.md`.

## Restricciones

- Costo cero. Textos en español simple, tono neutro, nada que parezca sanción.
- El repositorio es público: ni copias, ni datos, ni nombres reales, ni el nombre de la institución.
- Nada impide marcar: el aviso de privacidad informa, no bloquea.
- Las marcas no se borran ni se editan. Cambios de base solo para agregar.
- Las conexiones y claves las escribe el usuario en su terminal; nunca van en un chat ni en un archivo del repositorio.

## Antes de empezar: tres permisos

Sin los tres no se cargan datos reales.

1. **Institución:** visto bueno por escrito, responsable de los datos, texto del aviso, formato de la planilla, y quién guarda las copias y hasta cuándo.
2. **Alojamiento:** el plan gratuito de Vercel es solo para uso personal no comercial, y no está claro si este uso entra. Hay que preguntar a Vercel. Mientras no responda que sí, el piloto va en otro lugar:

| Opción | A favor | En contra |
|---|---|---|
| Servidor de la institución, con Docker | Los datos quedan ahí; sin límites de un plan gratuito | Necesita a alguien de sistemas y una dirección con HTTPS |
| Vercel y Neon, si Vercel dice que sí | Ya funciona | Depende de su respuesta |
| Render gratuito y Neon | Ya hay Dockerfile | Se duerme tras 15 minutos y tarda cerca de un minuto en despertar; Render no lo recomienda para producción |

3. **Pasantes:** saben qué se guarda y quién lo ve antes de su primera marca.

## Parte A: lo que se programa

### Tarea 1: qué se guarda y quién lo ve

**Archivos:** `src/app/que-se-guarda/page.tsx`, `src/app/inicio/`, `src/server/notice.ts`, `src/db/schema.ts` (`user.notice_seen_at`), migración, `tests/integration/notice.test.ts`, `tests/e2e/notice.spec.ts`.

**Interfaz:** `seenNotice(userId: string, now?: Date): Promise<void>`; repetirla conserva la primera fecha.

- [x] Página pública `/que-se-guarda`, enlazada desde el ingreso y el inicio. Dice qué se guarda (hora, distancia redondeada, número al azar del navegador, lo que escribe), qué no (coordenadas, fotos, modelo del celular), quién lo ve, para qué, y a quién preguntar.
- [x] La primera vez, el pasante ve arriba de su inicio un resumen de tres líneas, **Leer todo** y **Entendido**. Puede marcar sin tocarlo.
- [x] Pruebas: aparece una vez, no impide marcar, no vuelve tras **Entendido**, y otra persona no puede darlo por leído.

### Tarea 2: pendientes que molestarían en el uso diario

- [x] **Retirar una corrección:** el pasante puede retirar la que pidió mientras nadie la resolvió, y pedir otra. `withdrawCorrection(internId, correctionId, now?)`. Queda guardada como retirada. Prueba: retirar y aceptar a la vez deja un solo resultado.
- [x] **Asignación quitada:** si a un supervisor le quitan un pasante mientras lo revisa, lee "Este pasante ya no está asignado a ti" y vuelve a su lista.
- [x] **Sin activos:** con todos sus asignados inactivos, el inicio ya no dice que no tiene asignados.
- [x] **Celular compartido:** con varias personas y días, el aviso separa cuántos días fue con cada una.
- [x] **Revisado hasta** también en el informe de una persona.
- [x] **Teclado:** al abrir o cerrar un formulario, el foco queda en un lugar útil.

### Tarea 3: copias que se pueden restaurar

El plan gratuito de Neon solo permite volver atrás unas 6 horas: la copia propia es indispensable.

**Archivos:** `scripts/copia.mts`, `scripts/copia-probar.mts`, `scripts/copia-restaurar.mts`, `docs/despliegue.md`, `.gitignore`.

- [x] `npm run copia`: pide la conexión sin mostrarla, usa `pg_dump` 17 desde Docker y guarda un archivo cifrado con contraseña fuera del repositorio. Nunca deja una copia sin cifrar.
- [x] `npm run copia:probar archivo`: restaura en una base temporal local, cuenta pasantes, días y marcas, y borra solo esa base.
- [x] `npm run copia:restaurar archivo`: recupera la copia en una base vacía; se niega si ya tiene tablas.
- [x] Prueba con datos inventados: copiar, restaurar, mismos números. Un archivo dañado o una contraseña equivocada lo dicen y terminan con error.

### Tarea 4: resumen del piloto

**Archivos:** `src/server/pilot.ts`, `scripts/piloto.mts`, `tests/integration/pilot.test.ts`.

**Interfaz:** `pilotSummary(range: { from: string; to: string }, now?: Date): Promise<Summary>`.

- [x] `npm run piloto -- 2027-01-11 2027-01-22` muestra, **sin nombres**: días esperados, días con llegada y salida sin corregir, correcciones, días con verificación, marcas en oficina, lejos o sin ubicación, y cuántos días tardó la revisión (mediana).
- [x] Pruebas con una semana conocida, feriados y un rango vacío.

### Tarea 5: hojas para entregar

**Archivos:** `docs/piloto/{pasante,funcionario,supervisor,responsable}.md` y `docs/piloto/comparacion.md`.

- [x] Una hoja por rol, de un minuto de lectura y con capturas de datos inventados: entrar, lo que le toca hacer, qué pasa si se olvida, y a quién avisar.
- [x] La del responsable incluye la lista de la Parte B y qué hacer si la página no responde: seguir con WhatsApp y corregir después.
- [x] La de comparación es una tabla vacía para anotar lo que diga WhatsApp y lo que diga el sistema.

### Cierre de la Parte A

- [ ] Suite completa, Docker, una revisión independiente, una pasada de arreglos. Unir y publicar solo con el visto bueno del usuario.

## Parte B: el piloto

### Ensayo, un día, solo el equipo

- [ ] Un Android y un iPhone reales: instalar, marcar, mostrar el QR y escanearlo con brillo bajo.
- [ ] Marcar en cada piso, con WiFi y con datos móviles. Ajustar el radio de la oficina.
- [ ] Revisar un día, descargar la planilla, imprimirla y abrir el Excel en el programa de la institución.
- [ ] Hacer una copia y restaurarla.
- [ ] Desactivar las cuentas de prueba.

### Dos semanas

**Quiénes:** de 3 a 5 pasantes que quieran participar, 1 supervisor y 2 o 3 funcionarios. Conviene mezclar medio tiempo y tiempo completo.

| Cuándo | Qué se hace |
|---|---|
| Día 1 | 15 minutos juntos: entrar, leer el aviso, primera marca |
| Cada día | Marcar en el sistema **y** seguir con WhatsApp. Copia al cerrar |
| Viernes | El supervisor revisa la semana y se anota cuánto tardó. Se compara con WhatsApp |
| Mitad | Solo se corrige lo que impida usarlo |
| Último día | Planilla, resumen y cinco preguntas a cada persona |

### Cómo sabremos si funcionó

Son metas propuestas; la institución puede cambiarlas.

| Qué | Meta |
|---|---|
| Días con llegada y salida sin corregir | 85 % o más |
| Días en que el sistema y WhatsApp coinciden en la jornada | 95 % o más, y cada diferencia explicada |
| Revisar una semana de un pasante | 2 minutos o menos |
| Días en que alguien no pudo marcar por culpa del sistema | 1 como máximo |
| "¿Prefieres esto a la foto?" | La mayoría dice que sí |

**Se detiene** si se ven datos de otra persona, se pierden marcas o alguien pide retirarse: esa persona sale sin dar motivos.

### Después

- Cumple: se propone sumar al resto por áreas y dejar WhatsApp.
- Casi cumple: se corrige y se repite una semana.
- No cumple: se sigue con WhatsApp y queda escrito por qué.

## Foco de la revisión

1. Quien ya usaba el sistema antes del aviso: debe verlo una vez, sin perder nada.
2. Retirar una corrección al mismo tiempo que el supervisor la acepta.
3. La copia se corta a la mitad: no debe quedar un archivo que parezca bueno.
4. La conexión a la base no aparece en pantalla, en el historial ni en los procesos.
5. El resumen no permite reconocer a una persona cuando participan muy pocas.

## Fuera de esta etapa

- La demostración pública con datos inventados para el portafolio: va después, con su propia base.
- Mensajes por correo o WhatsApp, funciones de IA y carga masiva de cuentas.
