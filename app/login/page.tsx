"use client";
import { useState } from "react";

type Step = "email" | "pin";

export default function LoginPage() {
  const [step, setStep]   = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [pin, setPin]     = useState("");
  const [busy, setBusy]   = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function post(url: string, body: object) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  }

  async function sendPin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { ok, data } = await post("/api/auth/request", { email });
    setBusy(false);
    if (!ok) return setError(data.error ?? "No se pudo enviar el PIN.");
    setStep("pin");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { ok, data } = await post("/api/auth/verify", { pin });
    if (!ok) {
      setBusy(false);
      return setError(data.error ?? "PIN incorrecto.");
    }
    window.location.href = "/";
  }

  const input =
    "w-full rounded-xl px-4 py-3 text-base text-white outline-none transition focus:ring-2 focus:ring-[#E5690F]/60";
  const inputStyle = { background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.15)" };
  const button =
    "w-full rounded-xl px-4 py-3 text-base font-semibold text-white transition disabled:opacity-50";
  const buttonStyle = { background: "linear-gradient(135deg, #E5690F, #ff9f0a)" };

  return (
    <main className="min-h-screen flex items-center justify-center px-6"
      style={{ background: "radial-gradient(ellipse 80% 80% at 20% 20%, #1a0533 0%, transparent 60%), radial-gradient(ellipse 60% 60% at 80% 80%, #001a2e 0%, transparent 60%), #050510" }}>
      <div className="w-full max-w-sm rounded-3xl p-8"
        style={{
          background: "rgba(255,255,255,0.06)",
          border: "1px solid rgba(255,255,255,0.12)",
          backdropFilter: "blur(24px)",
          boxShadow: "0 8px 40px rgba(0,0,0,0.5)",
        }}>
        <div className="text-3xl mb-3">🚀</div>
        <h1 className="text-2xl font-bold text-white mb-1">VibeCoding</h1>
        <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.45)" }}>
          {step === "email"
            ? "Ingresa tu correo y te enviamos un PIN de acceso."
            : "Revisa tu correo e ingresa el PIN de 6 dígitos."}
        </p>

        {step === "email" ? (
          <form onSubmit={sendPin} className="space-y-4">
            <input className={input} style={inputStyle} type="email" required autoFocus
              autoComplete="username" placeholder="Correo" value={email}
              onChange={e => setEmail(e.target.value)} />
            <button className={button} style={buttonStyle} disabled={busy || !email}>
              {busy ? "Enviando…" : "Enviar PIN"}
            </button>
          </form>
        ) : (
          <form onSubmit={verify} className="space-y-4">
            <input className={`${input} text-center tracking-[0.5em] text-2xl font-mono`} style={inputStyle}
              inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus
              placeholder="······" value={pin}
              onChange={e => setPin(e.target.value.replace(/\D/g, ""))} />
            <button className={button} style={buttonStyle} disabled={busy || pin.length !== 6}>
              {busy ? "Verificando…" : "Entrar"}
            </button>
            <button type="button" className="w-full text-sm" style={{ color: "rgba(255,255,255,0.45)" }}
              onClick={() => { setStep("email"); setPin(""); setError(null); }}>
              ← Usar otro correo / reenviar PIN
            </button>
          </form>
        )}

        {error && (
          <p role="alert" className="mt-4 text-sm" style={{ color: "#ff453a" }}>{error}</p>
        )}
      </div>
    </main>
  );
}
