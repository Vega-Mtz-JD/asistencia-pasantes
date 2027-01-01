import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";

export const metadata: Metadata = { title: "Créditos" };

const link = "font-semibold text-primary underline underline-offset-4";
const LICENSE = <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" className={link}>CC BY-SA 4.0</a>;

export default function CreditsPage() {
  return (
    <PublicPage title="Créditos">
      <section className="grid max-w-prose gap-3">
        <h2 className="text-2xl font-semibold">Fotos del Illimani</h2>
        <p>
          Todos los fondos salen de una sola foto:{" "}
          <a href="https://commons.wikimedia.org/wiki/File:La_Paz_Skyline.jpg" className={link}>La Paz Skyline</a>,
          de EEJCC, publicada en Wikimedia Commons con licencia {LICENSE}.
        </p>
        <p>
          La luz, el cielo y el clima se cambiaron con inteligencia artificial para mostrar distintas horas,
          y la montaña se separó del cielo. No son fotos tomadas en esos momentos.
        </p>
        <p>Los fondos modificados conservan la misma licencia, {LICENSE}.</p>
      </section>
      <section className="grid max-w-prose gap-3">
        <h2 className="text-2xl font-semibold">Clima</h2>
        <p>
          El fondo cambia con el clima de La Paz según{" "}
          <a href="https://open-meteo.com/" className={link}>Open-Meteo</a>, con licencia{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/deed.es" className={link}>CC BY 4.0</a>.
          Solo se le pregunta por la ciudad: no recibe ningún dato de las personas.
        </p>
      </section>
    </PublicPage>
  );
}
