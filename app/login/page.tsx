"use client";
import { useState } from "react";
export default function Login() {
  const [pw, setPw] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
    if (r.ok) { window.location.href = "/"; return; }
    const j = await r.json().catch(() => ({})); setErr(j.error || "Gagal masuk."); setBusy(false);
  }
  return (<main style={{ maxWidth: 380, marginTop: 80 }}><form className="card" onSubmit={go}>
    <h1>Uji Lokasi Apotek Pratama</h1><p className="mute">Khusus tim internal.</p>
    <label htmlFor="pw">Kata sandi</label><input id="pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
    {err && <div className="warn">{err}</div>}<div style={{ marginTop: 12 }}><button disabled={busy || !pw}>Masuk</button></div></form></main>);
}
