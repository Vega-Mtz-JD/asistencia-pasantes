import { defineConfig } from "@playwright/test";
import { assertTestDatabase } from "./tests/test-database";

const databaseUrl = assertTestDatabase(
  process.env.E2E_DATABASE_URL ??
    "postgres://asistencia:asistencia@127.0.0.1:5433/asistencia_e2e_test",
);
process.env.DATABASE_URL = databaseUrl;
// La base y el puerto se pueden cambiar para correr varias partes (--shard) a la vez.
const port = process.env.E2E_PORT ?? "3100";
const baseURL = `http://localhost:${port}`;
// Las pruebas firman códigos QR con la misma clave que el servidor.
process.env.BETTER_AUTH_SECRET = "solo-para-pruebas-solo-para-pruebas";
process.env.BETTER_AUTH_URL = baseURL;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  workers: 1,
  reporter: "line",
  use: { baseURL, locale: "es-BO", trace: "retain-on-failure" },
  // Requiere `npm run build` antes: se prueba lo mismo que se publica.
  webServer: {
    command: `npx next start -p ${port}`,
    url: `${baseURL}/ingresar`,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: databaseUrl,
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: baseURL,
      // Las pruebas no salen a internet ni dependen de si llueve.
      WEATHER: "off",
    },
  },
});
