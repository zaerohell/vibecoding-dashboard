// lib/auth.ts
// Sesión sin base de datos: cookies firmadas con HMAC-SHA256 (Web Crypto, funciona
// en el middleware (Edge) y en las rutas API (Node)).
//
// Flujo: correo → PIN de 6 dígitos por email → cookie de sesión (7 días).
// El PIN nunca viaja en la cookie: solo su HMAC (con secret, correo, nonce y expiración).

export const SESSION_COOKIE   = "vc_session";
export const CHALLENGE_COOKIE = "vc_challenge";
export const SESSION_TTL_S    = 7 * 24 * 60 * 60; // 7 días
export const CHALLENGE_TTL_S  = 10 * 60;          // 10 min

/** Único correo autorizado. Se puede sobrescribir con ALLOWED_EMAIL en Vercel. */
export function allowedEmail(): string {
  return (process.env.ALLOWED_EMAIL ?? "zaero.hell@gmail.com").trim().toLowerCase();
}

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  bytes.forEach(b => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

export async function hmacHex(secret: string, data: string): Promise<string> {
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(data)));
  return Array.from(sig, b => b.toString(16).padStart(2, "0")).join("");
}

/** Comparación en tiempo constante de dos strings. */
export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a), y = enc.encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

/** Devuelve el secret o null si no está configurado (falla cerrado). */
export function authSecret(): string | null {
  const s = process.env.AUTH_SECRET;
  return s && s.length >= 16 ? s : null;
}

export async function signToken(payload: object, secret: string): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig  = b64url(new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(body))));
  return `${body}.${sig}`;
}

export async function verifyToken<T = Record<string, unknown>>(token: string | undefined, secret: string): Promise<T | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = b64url(new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(body))));
  if (!safeEqual(sig, expected)) return null;
  try {
    return JSON.parse(new TextDecoder().decode(fromB64url(body))) as T;
  } catch {
    return null;
  }
}

export type SessionPayload   = { e: string; x: number };
export type ChallengePayload = { e: string; x: number; n: string; h: string };

/** ¿La cookie de sesión es válida, no expiró y es del correo autorizado? */
export async function isValidSession(token: string | undefined): Promise<boolean> {
  const secret = authSecret();
  if (!secret) return false;
  const p = await verifyToken<SessionPayload>(token, secret);
  return !!p && typeof p.x === "number" && p.x > Date.now() / 1000 && safeEqual(p.e ?? "", allowedEmail());
}

export function pinDigest(secret: string, email: string, pin: string, nonce: string, exp: number) {
  return hmacHex(secret, `pin:${email}:${pin}:${nonce}:${exp}`);
}
