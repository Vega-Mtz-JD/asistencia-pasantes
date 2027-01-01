export const ROLES = ["admin", "supervisor", "staff", "viewer", "intern"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrador",
  supervisor: "Supervisor",
  staff: "Funcionario",
  viewer: "Observador",
  intern: "Pasante",
};
