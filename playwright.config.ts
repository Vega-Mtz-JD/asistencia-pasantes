import { defineConfig } from "@playwright/test";
import { assertTestDatabase } from "./tests/test-database";

const databaseUrl = assertTestDatabase(
  process.env.E2E_DATABASE_URL ??
    "postgres://asistencia:asistencia@127.0.0.1:5433/asistencia_e2e_test",
);
process.env.DATABASE_URL = databaseUrl;
const baseURL = "http://localhost:3100";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  workers: 1,
  reporter: "line",
  use: { baseURL, locale: "es-BO", trace: "retain-on-failure" },
  // Requiere `npm run build` antes: se prueba lo mismo que se publica.
  webServer: {
    command: "npx next start -p 3100",
    url: `${baseURL}/ingresar`,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: databaseUrl,
      BETTER_AUTH_SECRET: "solo-para-pruebas-solo-para-pruebas",
      BETTER_AUTH_URL: baseURL,
    },
  },
});
