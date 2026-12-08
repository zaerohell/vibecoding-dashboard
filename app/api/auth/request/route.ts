// POST /api/auth/request  { email }
// Si el correo es el autorizado, genera un PIN de 6 dígitos, lo manda por Gmail y
// deja una cookie "challenge" firmada (10 min). Siempre responde igual para no
// revelar qué correo está autorizado.
import { NextRequest, NextResponse } from "next/server";
import { randomInt, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import {
  CHALLENGE_COOKIE, CHALLENGE_TTL_S, allowedEmail, authSecret, pinDigest, signToken,
} from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const secret = authSecret();
  const gmailUser = process.env.GMAIL_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD;
  if (!secret || !gmailUser || !gmailPass) {
    return NextResponse.json(
      { error: "Login no configurado (faltan AUTH_SECRET, GMAIL_USER o GMAIL_APP_PASSWORD en Vercel)." },
      { status: 503 },
    );
  }

  if (!rateLimit(`req:${clientIp(req)}`, 5, 10 * 60_000)) {
    return NextResponse.json({ error: "Demasiados intentos. Espera unos minutos." }, { status: 429 });
  }

  let email = "";
  try {
    email = String((await req.json())?.email ?? "").trim().toLowerCase();
  } catch { /* cuerpo inválido */ }

  const res = NextResponse.json({ ok: true });
  if (email !== allowedEmail()) return res; // respuesta genérica, sin enviar nada

  const pin   = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const nonce = randomBytes(12).toString("hex");
  const exp   = Math.floor(Date.now() / 1000) + CHALLENGE_TTL_S;
  const h     = await pinDigest(secret, email, pin, nonce, exp);

  try {
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com", port: 465, secure: true,
      auth: { user: gmailUser, pass: gmailPass },
    });
    await transport.sendMail({
      from: `"VibeCoding Dashboard" <${gmailUser}>`,
      to: email,
      subject: `Tu PIN de acceso: ${pin}`,
      text: `Tu PIN para entrar al dashboard VibeCoding es ${pin}.\nExpira en 10 minutos. Si no lo pediste, ignora este correo.`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:24px;background:#0b0b1a;color:#fff;border-radius:16px">
        <p style="margin:0 0 8px;color:#9ca3af;font-size:13px">VibeCoding · Build in Public</p>
        <p style="margin:0 0 16px">Tu PIN de acceso:</p>
        <p style="font-size:36px;letter-spacing:10px;font-weight:700;margin:0 0 16px">${pin}</p>
        <p style="margin:0;color:#9ca3af;font-size:13px">Expira en 10 minutos. Si no lo pediste, ignora este correo.</p></div>`,
    });
  } catch (e: any) {
    console.error("[auth] no se pudo enviar el PIN:", e?.message);
    return NextResponse.json({ error: "No se pudo enviar el correo. Revisa GMAIL_USER / GMAIL_APP_PASSWORD." }, { status: 502 });
  }

  const token = await signToken({ e: email, x: exp, n: nonce, h }, secret);
  res.cookies.set(CHALLENGE_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
    path: "/api/auth", maxAge: CHALLENGE_TTL_S,
  });
  return res;
}
