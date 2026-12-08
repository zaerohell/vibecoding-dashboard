// POST /api/auth/verify  { pin }
// Valida el PIN contra la cookie "challenge" y, si coincide, abre la sesión (7 días).
import { NextRequest, NextResponse } from "next/server";
import {
  CHALLENGE_COOKIE, SESSION_COOKIE, SESSION_TTL_S, allowedEmail, authSecret,
  pinDigest, safeEqual, signToken, verifyToken, type ChallengePayload,
} from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const FAIL = () => NextResponse.json({ error: "PIN incorrecto o vencido." }, { status: 401 });

export async function POST(req: NextRequest) {
  const secret = authSecret();
  if (!secret) return NextResponse.json({ error: "Login no configurado." }, { status: 503 });

  if (!rateLimit(`ver:${clientIp(req)}`, 10, 10 * 60_000)) {
    return NextResponse.json({ error: "Demasiados intentos. Espera unos minutos." }, { status: 429 });
  }

  let pin = "";
  try {
    pin = String((await req.json())?.pin ?? "").replace(/\D/g, "");
  } catch { /* cuerpo inválido */ }
  if (pin.length !== 6) return FAIL();

  const ch = await verifyToken<ChallengePayload>(req.cookies.get(CHALLENGE_COOKIE)?.value, secret);
  if (!ch || ch.x < Date.now() / 1000 || !safeEqual(ch.e, allowedEmail())) return FAIL();

  // máx. 5 intentos por reto (en memoria de la instancia)
  if (!rateLimit(`nonce:${ch.n}`, 5, 10 * 60_000)) return FAIL();

  const expected = await pinDigest(secret, ch.e, pin, ch.n, ch.x);
  if (!safeEqual(expected, ch.h)) return FAIL();

  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_S;
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await signToken({ e: ch.e, x: exp }, secret), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
    path: "/", maxAge: SESSION_TTL_S,
  });
  res.cookies.set(CHALLENGE_COOKIE, "", { path: "/api/auth", maxAge: 0 });
  return res;
}
