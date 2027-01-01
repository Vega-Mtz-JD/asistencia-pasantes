import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { consume } from "./rate-limit";

const DAY = 60 * 60 * 24;

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 },
  session: { expiresIn: 30 * DAY, updateAge: DAY },
  user: {
    additionalFields: {
      role: { type: "string", required: true, input: false },
      active: { type: "boolean", required: true, input: false },
      mustChangePassword: { type: "boolean", required: true, input: false },
    },
  },
  // El nombre lo cambia el administrador, y la clave solo nuestra pantalla,
  // que además quita la marca de clave temporal.
  disabledPaths: ["/sign-up/email", "/update-user", "/change-password"],
  rateLimit: {
    enabled: process.env.NODE_ENV !== "development",
    customStorage: { consume },
    window: 60,
    max: 100,
    // Por IP. Toda la oficina sale por la misma, así que debe alcanzar para varios a la vez.
    customRules: { "/sign-in/email": { window: 60, max: 30 } },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email" || typeof ctx.body?.email !== "string") return;
      return { context: { body: { ...ctx.body, email: ctx.body.email.trim().toLowerCase() } } };
    }),
  },
  databaseHooks: {
    session: {
      create: {
        before: async ({ userId }) => {
          const [owner] = await db
            .select({ active: schema.user.active })
            .from(schema.user)
            .where(eq(schema.user.id, userId));
          // Mismo error que una clave mala: no se revela qué cuentas existen.
          if (!owner?.active)
            throw new APIError("UNAUTHORIZED", { code: "INVALID_EMAIL_OR_PASSWORD" });
        },
      },
    },
  },
  // Debe ir último: copia las cookies en las acciones de servidor.
  plugins: [nextCookies()],
});
