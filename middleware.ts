// middleware.ts — protege todo el dashboard con la sesión de PIN.
// Públicos: /login, /api/auth/* y /api/sync (webhook de ClickUp, con su propia firma).
// Si falta AUTH_SECRET, falla cerrado: nadie entra.
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (await isValidSession(req.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    // todo excepto: login, rutas de auth, webhook de sync y archivos estáticos de Next
    "/((?!login|api/auth|api/sync|_next/static|_next/image|favicon.ico).*)",
  ],
};
