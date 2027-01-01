import type { Metadata } from "next";
import Link from "next/link";
import { Sky } from "@/components/sky";
import { laPazHour } from "@/lib/time";
import { getSessionUser } from "@/server/guard";

export const metadata: Metadata = { title: "Qué se guarda y quién lo ve" };

/** Debe decir lo mismo que hace el sistema: si cambia lo que se guarda, cambia esta página. */
const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "Qué se guarda",
    items: [
      "Tu nombre, correo, área, carrera, fechas de pasantía y horario.",
      "La hora de cada llegada y salida, según el reloj del sistema.",
      "La distancia aproximada a la oficina y qué tan precisa era tu ubicación, si la compartes. Se pide solo al marcar.",
      "Si marcaste desde la red de la oficina: sí o no.",
      "Un número al azar que identifica tu navegador. Si dos personas marcan desde el mismo, tu supervisor recibe un aviso. Es una pista, no una prueba.",
      "Lo que escribes: qué hiciste, tus respuestas, tus correcciones y tus notas personales.",
      "Quién te verificó, qué decidió tu supervisor y los cambios hechos en tus registros.",
      "Al ingresar: tu dirección de internet y lo que el navegador dice de sí mismo, que a veces incluye el modelo del celular.",
    ],
  },
  {
    title: "Qué no se guarda",
    items: [
      "No se guarda el punto exacto donde estás: solo se usa un instante para calcular la distancia.",
      "No se sigue tu ubicación después de marcar.",
      "No se toman fotos ni se leen tus archivos, contactos o mensajes.",
      "Tu contraseña no se puede leer: se guarda cifrada.",
    ],
  },
  {
    title: "Quién lo ve",
    items: [
      "Tú ves tus días, tus horas y lo que decidió tu supervisor.",
      "Tus supervisores y observadores asignados ven tus horas, si marcaste en la oficina o lejos, quién te verificó, lo que escribiste y tus informes.",
      "Quien administra el sistema ve a todos y cuida las copias de seguridad.",
      "Tus notas personales solo las ves tú en el sistema. Quien maneja la base de datos o sus copias podría leerlas: no escribas ahí contraseñas.",
      "Un funcionario que escanea tu QR ve solo tu nombre, tu área y tu última marca del día. Después ve la lista de a quiénes verificó en los últimos 30 días, con la hora en que lo hizo.",
    ],
  },
  {
    title: "Para qué y hasta cuándo",
    items: [
      "Sirve para llevar tu asistencia y preparar la planilla.",
      "Las marcas no se borran ni se editan: si algo está mal, se corrige y queda anotado.",
      "Los datos están en un servidor de internet. La institución puede decirte cuál.",
      "El sistema no borra nada solo. La institución decide hasta cuándo se conserva.",
      "Si no quieres compartir tu ubicación, puedes marcar igual.",
    ],
  },
];

export default async function NoticePage() {
  const user = await getSessionUser();
  return (
    <>
      <header className="relative isolate overflow-hidden px-5 pt-10 pb-10 text-white sm:px-10 sm:pb-14">
        <Sky strip initialHour={laPazHour(new Date())} />
        <h1 className="mx-auto max-w-[59rem] text-4xl font-light tracking-tight text-balance sm:text-5xl">
          Qué se guarda y quién lo ve
        </h1>
      </header>
      <main className="mx-auto grid w-full max-w-5xl flex-1 content-start gap-8 px-5 py-8 sm:px-10">
        {SECTIONS.map(({ title, items }) => (
          <section key={title} className="grid max-w-prose gap-3">
            <h2 className="text-2xl font-semibold">{title}</h2>
            <ul className="grid list-disc gap-2 pl-5">
              {items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </section>
        ))}
        <p className="max-w-prose">
          ¿Tienes dudas, o algo está mal? Habla con tu supervisor o con quien administra el sistema.
        </p>
        <Link href={user?.active ? "/inicio" : "/ingresar"}
          className="w-fit font-semibold text-primary underline underline-offset-4">
          Volver
        </Link>
      </main>
    </>
  );
}
