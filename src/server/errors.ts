/** Error esperado. Su mensaje está en español y puede mostrarse a la persona. */
export class UserError extends Error {
  override name = "UserError";
}
