import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

// El ancho variable da los títulos anchos sin cargar otra letra.
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: { default: "Asistencia de pasantes", template: "%s | Asistencia de pasantes" },
  description: "Registro de asistencia de pasantes",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${archivo.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
