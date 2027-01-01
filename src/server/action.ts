import { UserError } from "./errors";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

/** Ejecuta una acción y convierte los errores esperados en un mensaje para la pantalla. */
export async function run<T>(work: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    throw error;
  }
}
