import { expect, test } from "vitest";
import { ROLES } from "@/lib/roles";
import { checkAccess, type SessionUser } from "@/server/guard";

const ana: SessionUser = {
  id: "1", name: "Ana", email: "ana@ejemplo.test", role: "intern", active: true, mustChangePassword: false,
};

test("sin sesión o con la cuenta inactiva pide ingresar", () => {
  expect(checkAccess(null, ROLES)).toBe("login");
  expect(checkAccess({ ...ana, active: false }, ROLES)).toBe("login");
});

test("con clave temporal pide cambiarla", () => {
  expect(checkAccess({ ...ana, mustChangePassword: true }, ROLES)).toBe("change-password");
});

test.each(ROLES)("el rol %s solo entra donde se le permite", (role) => {
  expect(checkAccess({ ...ana, role }, ["admin"])).toBe(role === "admin" ? "ok" : "forbidden");
  expect(checkAccess({ ...ana, role }, ROLES)).toBe("ok");
});
