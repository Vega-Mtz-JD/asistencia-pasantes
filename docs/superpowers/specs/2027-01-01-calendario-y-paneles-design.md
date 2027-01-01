# Calendario, días pasados y paneles

Diseño aprobado sobre la maqueta el 1 de enero de 2027. Los puntos de «Decisiones nuevas» se confirman con el plan.

**Por qué:** la información existe, pero está repartida en listas. Completar un día olvidado es un trámite escondido y el sistema se ve muy sencillo.

## Calendario

- Está en el inicio del pasante, debajo del botón para marcar. Cada día muestra solo su número y un color. Un punto indica que tiene nota y un borde, que es hoy.
- Debajo van la leyenda y el detalle del día tocado. Un lector de pantalla oye fecha, estado, feriado y nota.

| Estado | Cuándo |
|---|---|
| Aceptado | El supervisor lo aceptó |
| En revisión | Tiene marcas completas, una corrección enviada o una respuesta, y falta el supervisor |
| Por corregir | El supervisor pidió corregirlo, o falta la salida |
| Sin llenar | Se lo esperaba y no hay marcas |
| Feriado | Está en la lista de feriados y no tiene marcas |
| Sin asistencia | Cerrado como «No vino» o «Justificado»; el detalle dice cuál |

Hoy, los días futuros y los que no le tocan no llevan color de estado. Un feriado futuro sí.

## Días pasados

1. El pasante toca un día, pone sus horas y lo que hizo, y lo envía. Después puede pasar al siguiente sin llenar.
2. El día queda En revisión y no suma.
3. El supervisor lo acepta en un solo paso, con la jornada sugerida o la que elija, o pide corregirlo con un comentario obligatorio. Puede aceptar varios elegidos.
4. Si pide corregirlo, el pasante envía de nuevo. Puede repetirse.

- Se puede llenar desde el inicio de la pasantía, aunque la cuenta se haya creado después.
- El supervisor siempre ve «Llenado después». Esos días nunca entran en «Aceptar todo».
- Un día cerrado no se cambia: el supervisor debe reabrirlo.

## Notas

Una nota personal por fecha, de hasta 500 caracteres, para cualquier rol y también en fechas futuras. Ninguna pantalla, informe ni auditoría muestra su texto a otra persona. Quien maneja la base o sus copias sí podría leerla, y el aviso de privacidad lo dice.

## Paneles

| Rol | Qué agrega |
|---|---|
| Pasante | Resumen, calendario, horas por semana, anillo de días e historial semanal |
| Supervisor | Horas por pasante, asistencia por día, tabla del equipo y calendario de cada pasante |
| Observador | Lo mismo que el supervisor, sin decidir |
| Administrador | Lo mismo, con todos los pasantes, y horas por área |
| Funcionario | Las verificaciones que hizo en los últimos 30 días, feriados y notas; sin horas de pasantes |

Horas aceptadas y en revisión se cuentan por jornadas de 4 horas, igual que la planilla. Cada gráfico muestra sus números escritos.

## Enfoques

- **Ampliar las correcciones que ya existen (elegido):** conserva el historial y usa una sola regla para aceptar. Hay que unir dos pasos en uno.
- Crear un registro aparte para días llenados: separa bien, pero duplica reglas e informes.
- Dejar que el pasante agregue marcas directamente: más simple, pero parecerían marcas reales.

## Decisiones nuevas

- **Días anteriores a la cuenta:** el pasante los ve Sin llenar, pero no cuentan como «Sin registro» ni generan avisos para el supervisor hasta que los envíe. Se usa su horario actual para saber cuáles le tocaban.
- **Sin asistencia** es un sexto color, que no estaba en la maqueta: «No vino» y «Justificado» necesitan verse distintos de «Sin llenar».
- «Observado» y «Observar» pasan a «Por corregir» y «Pedir corrección» en todo el sistema, también en PDF y Excel.
- «Qué hice» es obligatorio al llenar un día vacío.

## Fuera de esto

Varias notas por día, recordatorios por correo o celular, y que el pasante descargue su propia planilla.
