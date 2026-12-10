"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
export default function AuthScreen() {
  const [mode,setMode] = useState<"login"|"register">("login");
  const [email,setEmail] = useState(""); const [password,setPassword] = useState("");
  const [username,setUsername] = useState(""); const [busy,setBusy] = useState(false); const [message,setMessage] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    const supabase = createClient();
    if (mode === "register") {
      const { error } = await supabase.auth.signUp({ email, password, options: { data: { username: username.trim() } } });
      if (error) setMessage(error.message);
      else setMessage("Pendaftaran berhasil. Jika konfirmasi email aktif, cek inbox untuk verifikasi, lalu login.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage(error.message); else window.location.reload();
    }
    setBusy(false);
  }
  return <main className="auth-wrap"><div className="auth-glow"/><section className="auth-card">
    <div className="brand-mark">N</div><p className="eyebrow">YOUR DIGITAL UNIVERSE</p><h1>Semua hal, <span>satu tempat.</span></h1>
    <p className="muted">Masuk ke ruang digital yang kamu butuhkan setiap hari.</p>
    <div className="tabs"><button className={mode==="login"?"active":""} onClick={()=>{setMode("login");setMessage("");}}>Login</button><button className={mode==="register"?"active":""} onClick={()=>{setMode("register");setMessage("");}}>Register</button></div>
    <form onSubmit={submit}>
      {mode==="register" && <label>Nama pengguna<input required minLength={3} value={username} onChange={e=>setUsername(e.target.value)} placeholder="Nama yang akan tampil"/></label>}
      <label>Email<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@email.com"/></label>
      <label>Password<input required minLength={6} type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Minimal 6 karakter"/></label>
      <button className="primary full" disabled={busy}>{busy?"Memproses…":mode==="login"?"Masuk ke NEXORA":"Buat akun"}</button>
    </form>
    {message && <p className="notice">{message}</p>}
    <p className="tiny">Dengan melanjutkan, kamu menyetujui aturan penggunaan layanan.</p>
  </section></main>;
}