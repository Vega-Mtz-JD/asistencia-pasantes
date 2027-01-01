import type { NextConfig } from "next";

// Sin cacheComponents: toda pantalla depende de la sesión y se genera al pedirla.
const nextConfig: NextConfig = {
  // Solo para Docker: copia lo mínimo para correr sin node_modules.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  // Lee su letra del disco al hacer el PDF: hay que llevarla al servidor.
  serverExternalPackages: ["pdfmake"],
  outputFileTracingIncludes: { "/informes/descargar": ["node_modules/pdfmake/fonts/**/*"] },
  turbopack: {
    root: __dirname,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
