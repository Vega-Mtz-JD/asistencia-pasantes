"use client";

import "./globals.css";
import ErrorPage from "./error";

/** Reemplaza a layout.tsx cuando falla el marco mismo de la página. */
export default function GlobalError() {
  return (
    <html lang="es">
      <body>
        <title>Error | Asistencia de pasantes</title>
        <ErrorPage />
      </body>
    </html>
  );
}
