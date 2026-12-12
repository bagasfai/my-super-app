"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "login") {
        await api("/auth/login", { method: "POST", body: { email, password } });
      } else {
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        await api("/auth/register", { method: "POST", body: { email, password, display_name: name, timezone } });
      }
      navigator.serviceWorker?.controller?.postMessage({ type: "clear-api" });
      router.replace(mode === "register" ? "/wallet" : "/");
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError(0, "unknown", String(err)));
      setBusy(false);
    }
  };

  const fieldErr = (k: string) => error?.fields[k] && <span className="field-error">{error.fields[k]}</span>;

  return (
    <main className="screen" style={{ paddingBottom: 40 }}>
      <div style={{ padding: "72px 24px 0", display: "flex", flexDirection: "column", gap: 28 }}>
        <div>
          <div style={{ display: "flex", gap: 3, height: 14, width: 120 }} aria-hidden="true">
            <div className="seg" style={{ width: "30%", background: "var(--rose)" }} />
            <div className="seg" style={{ width: "22%", background: "var(--pandan)", animationDelay: ".12s" }} />
            <div className="hatch" />
          </div>
          <h1 className="disp" style={{ margin: "18px 0 0", fontSize: 40, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.05 }}>
            {mode === "login" ? "Masuk" : "Buat akun"}
          </h1>
          <p style={{ margin: "8px 0 0", fontSize: 15, color: "var(--muted)", lineHeight: 1.5 }}>
            {mode === "login" ? "Lanjut catat uang hari ini." : "Satu akun buat semua catatan uangmu. Kategori dasar langsung disiapkan."}
          </p>
        </div>

        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {mode === "register" && (
            <label className="field-label">Nama panggilan
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" required />
              {fieldErr("display_name")}
            </label>
          )}
          <label className="field-label">Email
            <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
            {fieldErr("email")}
          </label>
          <label className="field-label">Password
            <input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "register" ? 8 : undefined} required />
            {fieldErr("password")}
          </label>
          {error && Object.keys(error.fields).length === 0 && <div className="field-error" role="alert">{error.message}</div>}
          <button className="primary-btn" type="submit" disabled={busy}>
            {busy ? "Sebentar…" : mode === "login" ? "Masuk" : "Buat akun"}
          </button>
        </form>

        <button className="link-btn" style={{ alignSelf: "center" }} onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(null); }}>
          {mode === "login" ? "Belum punya akun? Daftar" : "Sudah punya akun? Masuk"}
        </button>
      </div>
    </main>
  );
}
