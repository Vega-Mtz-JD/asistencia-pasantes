import type { MetadataRoute } from "next";

/** Permite agregar el sistema a la pantalla de inicio del celular. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Asistencia de pasantes",
    short_name: "Asistencia",
    description: "Registro de asistencia de pasantes",
    lang: "es",
    start_url: "/inicio",
    display: "standalone",
    background_color: "#101a4a",
    theme_color: "#101a4a",
    icons: [
      { src: "/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icono-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
