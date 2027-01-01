# Hoja de quien organiza el piloto

## Antes de cargar datos reales

- [ ] Visto bueno de la institución por escrito, con el texto de **Qué se guarda y quién lo ve** (`/que-se-guarda`).
- [ ] Acordado: quién responde por los datos, quién guarda las copias y hasta cuándo.
- [ ] Alojamiento permitido: respuesta de Vercel, o un servidor de la institución.
- [ ] La institución vio la planilla y le sirve.
- [ ] En Vercel, `DATABASE_URL`, `DATABASE_URL_DIRECT` y `BETTER_AUTH_URL` valen solo para Production.
- [ ] Cada pasante sabe qué se guarda y aceptó participar.

## Ensayo, un día antes, solo el equipo

- [ ] Un Android y un iPhone: entrar, marcar, mostrar el QR y escanearlo con brillo bajo.
- [ ] Marcar en cada piso, con WiFi y con datos móviles. Ajustar el radio en **Oficina**.
- [ ] Revisar un día, imprimir la planilla y abrir el Excel en el programa de la institución.
- [ ] `npm run copia` y `npm run copia:probar`.
- [ ] Desactivar las cuentas de prueba.

## Día 1

- [ ] Cuentas, áreas, horarios, feriados y asignaciones listos.
- [ ] 15 minutos juntos: todos entran y hacen su primera marca.

## Cada día

- [ ] Una copia al cerrar.
- [ ] Anotar si alguien no pudo marcar por culpa del sistema.

## Cada viernes

- [ ] El supervisor revisa la semana y anota cuánto tardó.
- [ ] Llenar [comparacion.md](comparacion.md), en papel o fuera del repositorio.

## Si la página no responde

1. Avisa: «hoy solo WhatsApp». Nadie pierde su día.
2. Abre `/api/salud`. Si no dice `{"ok":true}`, mira el panel de Vercel. Si lo dice y aun así no funciona, mira el de Neon: esa página no comprueba la base.
3. Cuando vuelva, los pasantes llenan ese día desde su calendario.

**Detén el piloto** si alguien ve datos de otra persona o se pierden marcas. Anota la hora y no borres nada.

Si alguien quiere retirarse, desactiva su cuenta. No hace falta que explique por qué.

## El día después de terminar

El resumen llega hasta ayer, por eso se pide al día siguiente.

```bash
npm run piloto -- 2027-01-11 2027-01-22 --publicado
```

Cambia las fechas por las del piloto. Pide la conexión de Neon sin mostrarla, y da totales sin nombres.

| Qué | Meta | Resultado |
|---|---|---|
| Con llegada y salida, sin corregir | 85 % o más | |
| Coincide con WhatsApp | 95 % o más | |
| Revisar la semana de un pasante | 2 minutos o menos | |
| Días en que alguien no pudo marcar por el sistema | 1 como máximo | |
| Prefieren esto a la foto | La mayoría | |

El primer resultado cuenta también los días **sin registro** que nadie decidió: cierra antes las faltas como «No vino» o «Justificado».

**Cinco preguntas para cada persona**
1. ¿Qué fue lo más fácil?
2. ¿Qué te molestó?
3. ¿Alguna vez no supiste qué hacer?
4. ¿Te pareció justo lo que se guarda y quién lo ve?
5. ¿Prefieres esto a la foto? ¿Por qué?
