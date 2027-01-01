import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/** Atajo para quien no tiene sesión. El permiso real lo comprueba requireUser. */
export function proxy(request: NextRequest) {
  // Una acción de servidor espera su propio formato de respuesta, no una redirección HTTP.
  if (getSessionCookie(request) || request.headers.has("next-action")) return NextResponse.next();
  return NextResponse.redirect(new URL("/ingresar", request.url));
}

export const config = {
  matcher: ["/((?!ingresar|api/auth|api/marcas|api/qr|api/salud|que-se-guarda|creditos|qr/|_next/|.*\\.[a-z0-9]+$).*)"],
};
