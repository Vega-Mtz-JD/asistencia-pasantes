# Aspecto nuevo del sistema

Estilo aprobado sobre una muestra interactiva el 1 de enero de 2027. Este documento lo lleva a todas las pantallas.

**Por qué:** el sistema funciona, pero se ve genérico: tarjetas blancas iguales, cielo grisáceo, sin íconos ni identidad. Tiene que verse formal, propio de La Paz y digno de un portafolio.

**No cambia:** qué puede hacer cada rol, las reglas, los textos que ya se entienden, los colores de los días ni los datos guardados.

**Sería un fracaso si:** marcar tarda más, los números no se leen sobre la foto, el movimiento molesta al trabajar o el celular se pone lento.

## Enfoques

| Enfoque | A favor | En contra |
|---|---|---|
| **Fotos reales en dos capas, preparadas de antemano (elegido)** | Se ve real, carga rápido y no depende de nadie | Hay que preparar cada foto |
| Seguir dibujando el cielo con código | No pesa | Es lo que se ve simple |
| Video o 3D | Muy llamativo | Pesa, gasta batería y distrae |

## Fondo según la hora

La hora es la del servidor, en La Paz. Se ve un solo fondo a la vez; el cambio es un fundido corto.

| Momento | Desde | Foto |
|---|---|---|
| Amanecer | 05:30 | Mauricio Espejo Chura, CC BY-SA 4.0 |
| Día | 07:30 | Jgbmac, CC BY-SA 4.0 |
| Tarde | 15:30 | La del día, con luz más cálida |
| Atardecer | 17:45 | Parallelepiped09, CC BY-SA 4.0 |
| Noche | 19:00 | EEJCC, CC BY-SA 4.0 |

- El Illimani queda en el mismo lugar en todas.
- Cada foto se guarda en dos capas, cielo y montaña, en tamaño para computadora y para celular. Solo se descarga la del momento. Meta: menos de 250 KB en celular y 550 KB en computadora.
- Mientras carga, o si falla, se ve un degradado de los mismos tonos y todo se puede usar.
- El autor y la licencia se ven en la foto o en **Créditos de las fotos**, con enlace al original y el aviso de que se recortaron. Las fotos adaptadas conservan su licencia CC BY-SA; el código no cambia la suya.

## Movimiento

- **Ingreso e inicio:** el cielo, el reloj y la montaña se mueven a distinta velocidad con el mouse y al bajar. El reloj se esconde detrás de la montaña.
- **Al marcar:** el botón confirma con un visto y la barra de la jornada se actualiza. Solo cuando el servidor confirmó.
- **Detalles:** los días y las barras aparecen una vez, en menos de un segundo.
- **Tablas, formularios, revisión e informes:** sin parallax.
- Con «reducir movimiento» activado, todo queda quieto. Nada se anima si la pestaña está oculta.

## Identidad

- **Letra:** Archivo, ancha en títulos y números grandes, normal en el resto.
- **Color:** azul noche para el menú, que toma el tono del momento; amarillo solo para la acción principal; los estados de los días quedan como están. Se mantiene el modo oscuro.
- **Personas:** círculo con iniciales y color fijo por persona. El nombre siempre va escrito.
- **Íconos:** los de Lucide, siempre con texto.
- **Forma:** secciones separadas por espacio y líneas finas. Las tarjetas quedan solo para lo que se abre o se elige.

## Navegación

- **Computadora:** menú lateral fijo, con la persona, **Contraseña** y **Cerrar sesión** abajo.
- **Celular:** barra inferior de hasta cuatro destinos y **Más** para el resto. Administrador: Inicio, Calendario, Informes, Cuentas y Más.

## Pantallas

| Pantalla | Cómo queda |
|---|---|
| Ingreso | Foto completa con el reloj; formulario a un lado, o abajo en celular |
| Inicio del pasante | Reloj, botón de marcar y barra de la jornada sobre la foto. Abajo, calendario con las horas de cada semana al lado, total del mes y **Te falta** |
| Inicio de supervisor y observador | Foto más baja con tres cifras. Tabla del mes por pasante, línea de tiempo de **Hoy** y **Para mirar** |
| Inicio del administrador | Lo mismo con todos, más horas por área |
| Inicio del funcionario | Foto baja, cómo escanear y a quiénes verificó, sin horas |
| Mi QR | El código grande sobre blanco, con el nombre; la foto queda arriba y nunca detrás del código |
| Verificar | Iniciales, nombre y área grandes, y un solo botón |
| Revisión | Lista de personas con iniciales y días por revisar; cada día en una fila más compacta, con las mismas opciones |
| Calendario, día y notas | Calendario grande y detalle al lado |
| Informes | Franja baja y tablas más claras; PDF y Excel con la misma identidad, sin cambiar columnas ni totales |
| Administración | Franja baja, formularios en dos columnas en computadora |
| Sin permiso, error y vacíos | Montaña de fondo, una frase y qué hacer |

La barra de la jornada muestra lo trabajado frente al horario de hoy. Sin horario ese día no hay barra, solo el tiempo desde la llegada. Nunca usa rojo ni cuenta atrasos.

## Comprobaciones

- Contraste de al menos 4,5:1 en todo texto sobre foto, medido en las cinco horas; 3:1 en números grandes.
- Ancho de 320 px sin desplazamiento lateral, modo claro y oscuro, teclado y lector de pantalla.
- Marcar sigue visible sin bajar en un celular de 360 × 640.
- La muestra llegó a 60 cuadros por segundo en la laptop; falta medir un celular real.
- Todas las pruebas actuales siguen pasando; las que dependen del menú se adaptan sin perder lo que comprueban.

## Después

- Nubes o lluvia según el clima.
- Elegir un fondo fijo en la cuenta.
- Logo de la institución, si lo autorizan.

## Queda a criterio de quien programe

Nombres de archivos y componentes, curvas de animación y medidas exactas, respetando la muestra.
