/** Error esperado. Su mensaje está en español y puede mostrarse a la persona. */
export class UserError extends Error {
  override name = "UserError";
}

const PG_CODES = { unique: "23505", "foreign-key": "23503" } as const;

/** Si la base rechazó la operación por ese tipo de restricción. */
export const violates = (error: unknown, kind: keyof typeof PG_CODES) =>
  error instanceof Error &&
  (error.cause as { code?: string } | undefined)?.code === PG_CODES[kind];
