import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node" },
      },
      {
        resolve: { alias },
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          environment: "node",
          fileParallelism: false,
          globalSetup: "./tests/integration/global-setup.ts",
          env: {
            DATABASE_URL:
              process.env.TEST_DATABASE_URL ??
              "postgres://asistencia:asistencia@127.0.0.1:5433/asistencia_test",
            BETTER_AUTH_SECRET: "solo-para-pruebas-solo-para-pruebas",
            BETTER_AUTH_URL: "http://localhost:3000",
          },
        },
      },
    ],
  },
});
