import "./env.mts";
import { parseArgs } from "node:util";
import { createAccount } from "@/server/accounts";

const { values } = parseArgs({ options: { name: { type: "string" }, email: { type: "string" } } });
if (!values.name || !values.email) {
  console.error('Uso: npm run admin:create -- --name "Nombre" --email correo@ejemplo.com');
  process.exit(1);
}

try {
  const { temporaryPassword } = await createAccount(null, {
    name: values.name, email: values.email, role: "admin",
  });
  console.log(`Administrador creado.\nContraseña temporal: ${temporaryPassword}`);
  console.log("Guárdala ahora: no volverá a mostrarse. Al ingresar te pedirá cambiarla.");
  process.exit(0);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
